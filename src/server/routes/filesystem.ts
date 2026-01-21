/**
 * Filesystem routes - Browse directories for project selection
 */

import { Router, Request, Response } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import { isGitRepo } from '../../core/git.js';

const execAsync = promisify(exec);

const router = Router();

interface DirectoryEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isGitRepo: boolean;
}

/**
 * GET /api/filesystem/browse - Browse directories
 * Query params:
 *   - path: Directory to browse (default: home directory)
 */
router.get('/browse', async (req: Request, res: Response) => {
  try {
    const requestedPath = (req.query.path as string) || os.homedir();
    const resolvedPath = path.resolve(requestedPath);

    // Security: Prevent directory traversal attacks
    const normalizedPath = path.normalize(resolvedPath);

    // Check if directory exists and is accessible
    const stats = await fs.stat(normalizedPath);
    if (!stats.isDirectory()) {
      res.status(400).json({ error: 'Path is not a directory' });
      return;
    }

    const entries = await fs.readdir(normalizedPath, { withFileTypes: true });

    // Filter to directories only, exclude hidden folders (starting with .)
    const directories: DirectoryEntry[] = [];

    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        const entryPath = path.join(normalizedPath, entry.name);
        const isRepo = await isGitRepo(entryPath).catch(() => false);

        directories.push({
          name: entry.name,
          path: entryPath,
          isDirectory: true,
          isGitRepo: isRepo,
        });
      }
    }

    // Sort: git repos first, then alphabetically
    directories.sort((a, b) => {
      if (a.isGitRepo && !b.isGitRepo) return -1;
      if (!a.isGitRepo && b.isGitRepo) return 1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      currentPath: normalizedPath,
      parentPath: path.dirname(normalizedPath),
      entries: directories,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      res.status(404).json({ error: 'Directory not found' });
    } else if ((error as NodeJS.ErrnoException).code === 'EACCES') {
      res.status(403).json({ error: 'Permission denied' });
    } else {
      res.status(500).json({ error: 'Failed to browse directory' });
    }
  }
});

/**
 * GET /api/filesystem/pick - Open native folder picker dialog
 */
router.get('/pick', async (_req: Request, res: Response) => {
  try {
    let selectedPath: string | null = null;
    const platform = os.platform();

    if (platform === 'darwin') {
      // macOS: use osascript
      const { stdout } = await execAsync(
        `osascript -e 'POSIX path of (choose folder with prompt "Select a git repository")'`
      );
      selectedPath = stdout.trim();
    } else if (platform === 'linux') {
      // Linux: try zenity or kdialog
      try {
        const { stdout } = await execAsync('zenity --file-selection --directory --title="Select a git repository"');
        selectedPath = stdout.trim();
      } catch {
        // Try kdialog as fallback
        const { stdout } = await execAsync('kdialog --getexistingdirectory ~');
        selectedPath = stdout.trim();
      }
    } else if (platform === 'win32') {
      // Windows: use PowerShell
      const { stdout } = await execAsync(
        `powershell -Command "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = 'Select a git repository'; if ($f.ShowDialog() -eq 'OK') { $f.SelectedPath }"`
      );
      selectedPath = stdout.trim();
    } else {
      res.status(400).json({ error: `Unsupported platform: ${platform}` });
      return;
    }

    if (!selectedPath) {
      res.status(400).json({ error: 'No folder selected' });
      return;
    }

    // Remove trailing slash if present
    selectedPath = selectedPath.replace(/\/+$/, '');

    res.json({ path: selectedPath });
  } catch (error) {
    // User cancelled the dialog
    res.status(400).json({ error: 'Folder selection cancelled' });
  }
});

export default router;

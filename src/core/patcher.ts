/**
 * Cross-repository patch operations
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { GitError } from './errors.js';
import type { CherryPickResult } from './types.js';

const execAsync = promisify(exec);

/**
 * Generate a patch file for a commit
 */
export async function generatePatch(
  repoPath: string,
  hash: string
): Promise<string> {
  try {
    // Create temp directory for patch
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-patch-'));
    const patchPath = path.join(tempDir, `${hash}.patch`);

    // Generate patch using git format-patch
    await execAsync(`git format-patch -1 ${hash} --stdout > "${patchPath}"`, {
      cwd: repoPath,
    });

    // Read and return patch content
    const patchContent = fs.readFileSync(patchPath, 'utf-8');

    // Clean up
    fs.rmSync(tempDir, { recursive: true });

    return patchContent;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(
      `Failed to generate patch for ${hash}: ${message}`,
      'format-patch',
      repoPath
    );
  }
}

/**
 * Apply a patch to a repository
 */
export async function applyPatch(
  repoPath: string,
  patchContent: string
): Promise<CherryPickResult> {
  // Create temp file for patch
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-apply-'));
  const patchPath = path.join(tempDir, 'commit.patch');

  try {
    // Write patch to temp file
    fs.writeFileSync(patchPath, patchContent);

    // Apply patch using git am
    await execAsync(`git am "${patchPath}"`, {
      cwd: repoPath,
    });

    // Get the new commit hash
    const { stdout } = await execAsync('git rev-parse HEAD', {
      cwd: repoPath,
    });
    const newHash = stdout.trim();

    return {
      success: true,
      newHash,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // Check for conflicts
    if (message.includes('conflict') || message.includes('CONFLICT') || message.includes('patch does not apply')) {
      // Try to get conflicted files
      let conflictFiles: string[] = [];
      try {
        const { stdout } = await execAsync('git diff --name-only --diff-filter=U', {
          cwd: repoPath,
        });
        conflictFiles = stdout.trim().split('\n').filter(Boolean);
      } catch {
        // Ignore errors getting conflict files
      }

      // Abort the apply
      try {
        await execAsync('git am --abort', { cwd: repoPath });
      } catch {
        // Ignore abort errors
      }

      return {
        success: false,
        error: `Conflict applying patch`,
        conflictFiles,
      };
    }

    // Abort on any error
    try {
      await execAsync('git am --abort', { cwd: repoPath });
    } catch {
      // Ignore abort errors
    }

    return {
      success: false,
      error: message,
    };
  } finally {
    // Clean up temp directory
    fs.rmSync(tempDir, { recursive: true });
  }
}

/**
 * Copy a commit from source repo to target repo using patch
 */
export async function copyCommit(
  sourceRepoPath: string,
  targetRepoPath: string,
  hash: string
): Promise<CherryPickResult> {
  // Generate patch from source
  const patchContent = await generatePatch(sourceRepoPath, hash);

  // Apply to target
  return applyPatch(targetRepoPath, patchContent);
}

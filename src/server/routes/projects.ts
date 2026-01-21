/**
 * Projects routes - CRUD for git repositories
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  getAllProjects,
  getProjectById,
  getProjectByPath,
  createProject,
  deleteProject,
} from '../../core/db.js';
import { getBranches, getCommitLog, getUnpushedCommits, isGitRepo, getRemoteUrl } from '../../core/git.js';
import type { CreateProjectInput } from '../../core/types.js';

const router = Router();

/**
 * GET /api/projects - List all projects
 */
router.get('/', (_req: Request, res: Response) => {
  const projects = getAllProjects();
  res.json(projects);
});

/**
 * GET /api/projects/:id - Get project by ID
 */
router.get('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const project = getProjectById(id);

  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  res.json(project);
});

/**
 * POST /api/projects - Create a new project
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input: CreateProjectInput = req.body;

    if (!input.name || !input.path) {
      res.status(400).json({ error: 'Name and path are required' });
      return;
    }

    // Check if path is a valid git repo
    const isRepo = await isGitRepo(input.path);
    if (!isRepo) {
      res.status(400).json({ error: 'Path is not a valid git repository' });
      return;
    }

    // Check if project with this path already exists
    const existing = getProjectByPath(input.path);
    if (existing) {
      res.status(409).json({ error: 'Project with this path already exists', existing });
      return;
    }

    // Auto-detect remote URL if not provided
    if (!input.remote_url) {
      const remoteUrl = await getRemoteUrl(input.path);
      if (remoteUrl) {
        input.remote_url = remoteUrl;
      }
    }

    const project = createProject(input);
    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/projects/:id - Delete a project
 */
router.delete('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const deleted = deleteProject(id);

  if (!deleted) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  res.status(204).send();
});

/**
 * GET /api/projects/:id/branches - List branches for a project
 */
router.get('/:id/branches', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parseInt(req.params.id ?? '', 10);
    const project = getProjectById(id);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const branches = await getBranches(project.path);
    res.json(branches);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/projects/:id/commits - Get recent commits for a project
 */
router.get('/:id/commits', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parseInt(req.params.id ?? '', 10);
    const branch = (req.query.branch as string) || 'HEAD';
    const count = parseInt((req.query.count as string) || '50', 10);

    const project = getProjectById(id);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const commits = await getCommitLog(project.path, branch, count);
    res.json(commits);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/projects/:id/unpushed - Get commits not yet pushed to remote
 */
router.get('/:id/unpushed', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parseInt(req.params.id ?? '', 10);
    const branch = (req.query.branch as string) || 'HEAD';

    const project = getProjectById(id);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const commits = await getUnpushedCommits(project.path, branch);
    res.json(commits);
  } catch (error) {
    next(error);
  }
});

export default router;

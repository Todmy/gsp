/**
 * Features routes - CRUD for commit groupings
 */

import { Router, Request, Response } from 'express';
import {
  getAllFeatures,
  getFeatureById,
  createFeature,
  updateFeature,
  deleteFeature,
  getCommitsByFeature,
} from '../../core/db.js';
import type { CreateFeatureInput } from '../../core/types.js';

const router = Router();

// Color palette for features
const COLORS = [
  '#3B82F6', // blue
  '#10B981', // green
  '#F59E0B', // amber
  '#EF4444', // red
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#84CC16', // lime
];

/**
 * GET /api/features - List all features
 */
router.get('/', (_req: Request, res: Response) => {
  const features = getAllFeatures();
  res.json(features);
});

/**
 * GET /api/features/:id - Get feature by ID
 */
router.get('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const feature = getFeatureById(id);

  if (!feature) {
    res.status(404).json({ error: 'Feature not found' });
    return;
  }

  res.json(feature);
});

/**
 * POST /api/features - Create a new feature
 */
router.post('/', (req: Request, res: Response) => {
  const input: CreateFeatureInput = req.body;

  if (!input.name) {
    res.status(400).json({ error: 'Name is required' });
    return;
  }

  if (!input.source_project_id || !input.source_branch) {
    res.status(400).json({ error: 'Source project and branch are required' });
    return;
  }

  if (!input.target_project_id || !input.target_branch) {
    res.status(400).json({ error: 'Target project and branch are required' });
    return;
  }

  // Auto-assign color if not provided
  if (!input.color) {
    const existingFeatures = getAllFeatures();
    const colorIndex = existingFeatures.length % COLORS.length;
    input.color = COLORS[colorIndex] ?? COLORS[0] ?? '#3B82F6';
  }

  const feature = createFeature(input);
  res.status(201).json(feature);
});

/**
 * PATCH /api/features/:id - Update a feature
 */
router.patch('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const updates: Partial<CreateFeatureInput> = req.body;

  const feature = updateFeature(id, updates);

  if (!feature) {
    res.status(404).json({ error: 'Feature not found' });
    return;
  }

  res.json(feature);
});

/**
 * DELETE /api/features/:id - Delete a feature
 */
router.delete('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);

  // Check if feature has commits
  const commits = getCommitsByFeature(id);
  if (commits.length > 0) {
    res.status(409).json({
      error: 'Cannot delete feature with commits',
      commit_count: commits.length,
    });
    return;
  }

  const deleted = deleteFeature(id);

  if (!deleted) {
    res.status(404).json({ error: 'Feature not found' });
    return;
  }

  res.status(204).send();
});

/**
 * GET /api/features/:id/commits - Get commits for a feature
 */
router.get('/:id/commits', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const feature = getFeatureById(id);

  if (!feature) {
    res.status(404).json({ error: 'Feature not found' });
    return;
  }

  const commits = getCommitsByFeature(id);
  res.json(commits);
});

export default router;

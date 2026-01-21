/**
 * Commits routes - Queue operations
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  getAllCommits,
  getCommitById,
  getCommitsByFeature,
  createCommit,
  updateCommit,
  deleteCommit,
  reorderCommit,
  markCommitDone,
  markCommitFailed,
  createLog,
  getFeatureById,
  getProjectById,
} from '../../core/db.js';
import { getDiff, getLinesChanged, cherryPick, push, checkout, getCurrentBranch } from '../../core/git.js';
import { copyCommit } from '../../core/patcher.js';
import { estimateDuration } from '../../core/estimator.js';
import { scheduleCommits, getWorkConfig } from '../../core/scheduler.js';
import { OrderValidationError } from '../../core/errors.js';
import type { CreateCommitInput, UpdateCommitInput, ReorderRequest, QueuedCommit } from '../../core/types.js';

const router = Router();

/**
 * Validate commit order within a feature
 * Returns error message if invalid, null if valid
 */
function validateOrder(featureId: number, parentCommitId: number | null | undefined, newOrderIndex: number): string | null {
  if (!parentCommitId) return null;

  const parent = getCommitById(parentCommitId);
  if (!parent) return 'Parent commit not found';

  // Parent must have a lower order index
  if (parent.order_index >= newOrderIndex) {
    return `Cannot place commit before its parent (parent is at position ${parent.order_index})`;
  }

  // Parent must be in the same feature
  if (parent.feature_id !== featureId) {
    return 'Parent commit must be in the same feature';
  }

  return null;
}

/**
 * GET /api/commits - List all queued commits
 */
router.get('/', (req: Request, res: Response) => {
  const featureId = req.query.feature_id ? parseInt(req.query.feature_id as string, 10) : undefined;
  const status = req.query.status as string | undefined;

  let commits = featureId ? getCommitsByFeature(featureId) : getAllCommits();

  if (status) {
    commits = commits.filter((c) => c.status === status);
  }

  res.json(commits);
});

/**
 * GET /api/commits/:id - Get commit by ID
 */
router.get('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const commit = getCommitById(id);

  if (!commit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  res.json(commit);
});

/**
 * POST /api/commits - Add commits to queue
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const inputs: CreateCommitInput[] = Array.isArray(req.body) ? req.body : [req.body];
    const startTime = req.query.start_time
      ? new Date(req.query.start_time as string)
      : new Date();

    if (inputs.length === 0) {
      res.status(400).json({ error: 'At least one commit is required' });
      return;
    }

    // Validate all inputs
    for (const input of inputs) {
      if (!input.feature_id || !input.hash || !input.message) {
        res.status(400).json({ error: 'feature_id, hash, and message are required' });
        return;
      }

      const feature = getFeatureById(input.feature_id);
      if (!feature) {
        res.status(400).json({ error: `Feature ${input.feature_id} not found` });
        return;
      }
    }

    // Get feature for diff lookup
    const firstFeature = getFeatureById(inputs[0]?.feature_id ?? 0);
    if (!firstFeature) {
      res.status(400).json({ error: 'Feature not found' });
      return;
    }

    const sourceProject = getProjectById(firstFeature.source_project_id);
    if (!sourceProject) {
      res.status(400).json({ error: 'Source project not found' });
      return;
    }

    // Fetch diffs and estimate durations for commits without them
    const processedInputs: CreateCommitInput[] = [];

    for (const input of inputs) {
      let linesChanged = input.lines_changed;
      let diff = input.diff;
      let duration = input.duration_minutes;

      // Fetch diff if not provided
      if (!diff) {
        try {
          diff = await getDiff(sourceProject.path, input.hash);
        } catch {
          // Ignore diff fetch errors
        }
      }

      // Get lines changed if not provided
      if (linesChanged === undefined) {
        try {
          linesChanged = await getLinesChanged(sourceProject.path, input.hash);
        } catch {
          linesChanged = 0;
        }
      }

      // Estimate duration if not provided
      if (!duration) {
        duration = estimateDuration(linesChanged);
      }

      processedInputs.push({
        ...input,
        diff,
        lines_changed: linesChanged,
        duration_minutes: duration,
      });
    }

    // Calculate scheduled times
    const durations = processedInputs.map((i) => i.duration_minutes);
    const scheduledTimes = scheduleCommits(startTime, durations, getWorkConfig());

    // Create commits
    const createdCommits: QueuedCommit[] = [];
    let previousCommitId: number | undefined;

    for (let i = 0; i < processedInputs.length; i++) {
      const input = processedInputs[i];
      if (!input) continue;

      const scheduledAt = scheduledTimes[i];

      const commit = createCommit({
        ...input,
        scheduled_at: scheduledAt?.toISOString(),
        parent_commit_id: input.parent_commit_id ?? previousCommitId,
      });

      createdCommits.push(commit);
      previousCommitId = commit.id;

      createLog({
        commit_id: commit.id,
        action: 'schedule',
        message: `Scheduled for ${scheduledAt?.toISOString()}`,
      });
    }

    res.status(201).json(createdCommits);
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/commits/:id - Update a commit
 * If duration_minutes or scheduled_at changes, reschedule subsequent commits
 */
router.patch('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const updates: UpdateCommitInput = req.body;
  const reschedule = req.query.reschedule !== 'false';

  const existingCommit = getCommitById(id);
  if (!existingCommit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  // Don't allow updating done commits
  if (existingCommit.status === 'done') {
    res.status(400).json({ error: 'Cannot update completed commit' });
    return;
  }

  const commit = updateCommit(id, updates);

  // Reschedule subsequent commits if duration or scheduled_at changed
  if (reschedule && (updates.duration_minutes !== undefined || updates.scheduled_at !== undefined)) {
    const allCommits = getAllCommits()
      .filter((c) => c.status === 'pending' && c.order_index > existingCommit.order_index)
      .sort((a, b) => a.order_index - b.order_index);

    if (allCommits.length > 0) {
      // Start from this commit's end time
      const updatedCommit = getCommitById(id);
      if (!updatedCommit) {
        res.json({ commit, commits: getAllCommits() });
        return;
      }
      const thisCommitEnd = new Date(updatedCommit.scheduled_at || Date.now());
      thisCommitEnd.setMinutes(thisCommitEnd.getMinutes() + updatedCommit.duration_minutes);

      const durations = allCommits.map((c) => c.duration_minutes);
      const newTimes = scheduleCommits(thisCommitEnd, durations, getWorkConfig());

      for (let i = 0; i < allCommits.length; i++) {
        const c = allCommits[i];
        const newTime = newTimes[i];
        if (c && newTime) {
          updateCommit(c.id, { scheduled_at: newTime.toISOString() });
        }
      }
    }
  }

  // Return all commits so UI can update
  const commits = getAllCommits();
  res.json({ commit, commits });
});

/**
 * DELETE /api/commits/:id - Remove a commit from queue
 */
router.delete('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);

  const commit = getCommitById(id);
  if (!commit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  // Don't allow deleting done commits
  if (commit.status === 'done') {
    res.status(400).json({ error: 'Cannot delete completed commit' });
    return;
  }

  // Check if this commit is a parent of other commits
  const allCommits = getAllCommits();
  const hasChildren = allCommits.some((c) => c.parent_commit_id === id);

  if (hasChildren) {
    res.status(409).json({ error: 'Cannot delete commit that has dependent commits' });
    return;
  }

  const deleted = deleteCommit(id);

  if (!deleted) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  createLog({
    commit_id: id,
    action: 'skip',
    message: 'Removed from queue',
  });

  res.status(204).send();
});

/**
 * POST /api/commits/:id/run - Run a commit immediately
 */
router.post('/:id/run', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = parseInt(req.params.id ?? '', 10);
    const commit = getCommitById(id);

    if (!commit) {
      res.status(404).json({ error: 'Commit not found' });
      return;
    }

    if (commit.status !== 'pending' && commit.status !== 'failed') {
      res.status(400).json({ error: 'Can only run pending or failed commits' });
      return;
    }

    // Check parent is done
    if (commit.parent_commit_id) {
      const parent = getCommitById(commit.parent_commit_id);
      if (parent && parent.status !== 'done') {
        res.status(400).json({ error: 'Parent commit must be completed first' });
        return;
      }
    }

    const feature = getFeatureById(commit.feature_id);
    if (!feature) {
      res.status(400).json({ error: 'Feature not found' });
      return;
    }

    const sourceProject = getProjectById(feature.source_project_id);
    const targetProject = getProjectById(feature.target_project_id);

    if (!sourceProject || !targetProject) {
      res.status(400).json({ error: 'Project not found' });
      return;
    }

    // Mark as in progress
    updateCommit(id, { status: 'in_progress' });

    try {
      let newHash: string | undefined;

      if (sourceProject.id === targetProject.id) {
        // Same repo - cherry-pick
        const currentBranch = await getCurrentBranch(targetProject.path);
        if (currentBranch !== feature.target_branch) {
          await checkout(targetProject.path, feature.target_branch);
        }

        const result = await cherryPick(targetProject.path, commit.hash);
        if (!result.success) {
          throw new Error(result.error || 'Cherry-pick failed');
        }
        newHash = result.newHash;
      } else {
        // Different repos - patch
        const result = await copyCommit(sourceProject.path, targetProject.path, commit.hash);
        if (!result.success) {
          throw new Error(result.error || 'Patch failed');
        }
        newHash = result.newHash;
      }

      // Push
      const pushResult = await push(targetProject.path, feature.target_branch);
      if (!pushResult.success) {
        throw new Error(pushResult.error || 'Push failed');
      }

      const updatedCommit = markCommitDone(id, newHash || commit.hash);
      createLog({
        commit_id: id,
        action: 'push',
        message: `Manually pushed to ${feature.target_branch}`,
      });

      res.json(updatedCommit);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const failedCommit = markCommitFailed(id, message);
      createLog({
        commit_id: id,
        action: 'fail',
        message: `Manual run failed: ${message}`,
      });
      res.status(500).json({ error: message, commit: failedCommit });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/commits/:id/skip - Skip a commit
 */
router.post('/:id/skip', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const commit = getCommitById(id);

  if (!commit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  if (commit.status === 'done') {
    res.status(400).json({ error: 'Cannot skip completed commit' });
    return;
  }

  const updatedCommit = updateCommit(id, { status: 'skipped' });
  createLog({
    commit_id: id,
    action: 'skip',
    message: 'Skipped by user',
  });

  res.json(updatedCommit);
});

/**
 * POST /api/commits/:id/retry - Retry a failed commit
 */
router.post('/:id/retry', (req: Request, res: Response) => {
  const id = parseInt(req.params.id ?? '', 10);
  const commit = getCommitById(id);

  if (!commit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  if (commit.status !== 'failed') {
    res.status(400).json({ error: 'Can only retry failed commits' });
    return;
  }

  // Reset to pending with cleared error
  const updatedCommit = updateCommit(id, {
    status: 'pending',
    error_message: undefined,
  });

  createLog({
    commit_id: id,
    action: 'retry',
    message: 'Reset for retry',
  });

  res.json(updatedCommit);
});

/**
 * POST /api/commits/reorder - Reorder commits
 */
router.post('/reorder', (req: Request, res: Response) => {
  const request: ReorderRequest = req.body;

  if (!request.commit_id || request.new_order_index === undefined) {
    res.status(400).json({ error: 'commit_id and new_order_index are required' });
    return;
  }

  const commit = getCommitById(request.commit_id);
  if (!commit) {
    res.status(404).json({ error: 'Commit not found' });
    return;
  }

  if (commit.status === 'done') {
    res.status(400).json({ error: 'Cannot reorder completed commit' });
    return;
  }

  // Validate order constraints
  const orderError = validateOrder(commit.feature_id, commit.parent_commit_id, request.new_order_index);
  if (orderError) {
    throw new OrderValidationError(orderError, commit.id, orderError);
  }

  // Also validate that we're not moving after any of our children
  const allCommits = getAllCommits();
  const children = allCommits.filter((c) => c.parent_commit_id === commit.id);

  for (const child of children) {
    if (child.order_index <= request.new_order_index) {
      res.status(400).json({
        error: `Cannot move after child commit at position ${child.order_index}`,
      });
      return;
    }
  }

  reorderCommit(request.commit_id, request.new_order_index);

  createLog({
    commit_id: commit.id,
    action: 'reorder',
    message: `Moved from position ${commit.order_index} to ${request.new_order_index}`,
  });

  // Return updated commits list
  const commits = getAllCommits();
  res.json(commits);
});

export default router;

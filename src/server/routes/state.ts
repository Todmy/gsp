/**
 * State routes - pause/resume/run scheduler
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  isRunning,
  setRunning,
  setState,
  getState,
  getPendingCommits,
  getNextScheduledCommit,
  updateCommit,
  markCommitDone,
  markCommitFailed,
  createLog,
  getProjectById,
  getFeatureById,
} from '../../core/db.js';
import { cherryPick, push, checkout, getCurrentBranch } from '../../core/git.js';
import { copyCommit } from '../../core/patcher.js';
import type { AppState, QueuedCommit } from '../../core/types.js';

const router = Router();

// Background scheduler interval reference
let schedulerInterval: NodeJS.Timeout | null = null;

/**
 * Process a single commit (exported for scheduler)
 */
export async function processCommit(commit: QueuedCommit): Promise<{ success: boolean; error?: string }> {
  const feature = getFeatureById(commit.feature_id);
  if (!feature) {
    return { success: false, error: 'Feature not found' };
  }

  const sourceProject = getProjectById(feature.source_project_id);
  const targetProject = getProjectById(feature.target_project_id);

  if (!sourceProject || !targetProject) {
    return { success: false, error: 'Project not found' };
  }

  // Mark as in progress
  updateCommit(commit.id, { status: 'in_progress' });

  try {
    let newHash: string | undefined;

    if (sourceProject.id === targetProject.id) {
      // Same repo - use cherry-pick or just push if same branch
      const currentBranch = await getCurrentBranch(targetProject.path);

      // Checkout target branch if not already on it
      if (currentBranch !== feature.target_branch) {
        await checkout(targetProject.path, feature.target_branch);
      }

      // If source and target branch are same, just push (no cherry-pick needed)
      if (feature.source_branch === feature.target_branch) {
        newHash = commit.hash;
      } else {
        const result = await cherryPick(targetProject.path, commit.hash);

        if (!result.success) {
          throw new Error(result.error || 'Cherry-pick failed');
        }

        newHash = result.newHash;
      }
    } else {
      // Different repos - use patch
      const result = await copyCommit(
        sourceProject.path,
        targetProject.path,
        commit.hash
      );

      if (!result.success) {
        throw new Error(result.error || 'Patch failed');
      }

      newHash = result.newHash;
    }

    // Push to remote
    const pushResult = await push(targetProject.path, feature.target_branch);

    if (!pushResult.success) {
      throw new Error(pushResult.error || 'Push failed');
    }

    // Mark as done
    markCommitDone(commit.id, newHash || commit.hash);
    createLog({
      commit_id: commit.id,
      action: 'push',
      message: `Pushed commit ${commit.hash} to ${feature.target_branch}`,
    });

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // Check if we should retry
    if (commit.retries < 3) {
      markCommitFailed(commit.id, message);
      createLog({
        commit_id: commit.id,
        action: 'retry',
        message: `Attempt ${commit.retries + 1} failed: ${message}`,
      });
    } else {
      updateCommit(commit.id, { status: 'failed', error_message: message });
      createLog({
        commit_id: commit.id,
        action: 'fail',
        message: `Failed after 3 retries: ${message}`,
      });
    }

    return { success: false, error: message };
  }
}

/**
 * Run the scheduler check - process due commits
 */
async function runSchedulerCheck(): Promise<void> {
  if (!isRunning()) {
    return;
  }

  const now = new Date();
  const pendingCommits = getPendingCommits();

  // Filter to commits that are due
  const dueCommits = pendingCommits.filter((c) => {
    if (!c.scheduled_at) return false;
    return new Date(c.scheduled_at) <= now;
  });

  if (dueCommits.length === 0) {
    return;
  }

  console.log(`[Scheduler] Processing ${dueCommits.length} due commit(s)...`);

  for (const commit of dueCommits) {
    const result = await processCommit(commit);
    if (result.success) {
      console.log(`[Scheduler] ✓ Pushed commit ${commit.hash.substring(0, 7)}`);
    } else {
      console.log(`[Scheduler] ✗ Failed commit ${commit.hash.substring(0, 7)}: ${result.error}`);
    }
  }

  // Update last run time
  setState('last_run', now.toISOString());
}

/**
 * Start the background scheduler
 */
export function startScheduler(intervalMs = 60000): void {
  if (schedulerInterval) {
    console.log('[Scheduler] Already running');
    return;
  }

  console.log(`[Scheduler] Starting (checking every ${intervalMs / 1000}s)...`);

  // Run immediately on start
  runSchedulerCheck().catch((err) => {
    console.error('[Scheduler] Error:', err);
  });

  // Then run at interval
  schedulerInterval = setInterval(() => {
    runSchedulerCheck().catch((err) => {
      console.error('[Scheduler] Error:', err);
    });
  }, intervalMs);
}

/**
 * Stop the background scheduler
 */
export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[Scheduler] Stopped');
  }
}

/**
 * GET /api/state - Get current scheduler state
 */
router.get('/', (_req: Request, res: Response) => {
  const running = isRunning();
  const pendingCommits = getPendingCommits();
  const nextCommit = getNextScheduledCommit();

  const state: AppState = {
    running,
    last_run: getState('last_run') || null,
    pending_count: pendingCommits.length,
    next_scheduled: nextCommit?.scheduled_at || null,
  };

  res.json(state);
});

/**
 * POST /api/state/pause - Pause the scheduler
 */
router.post('/pause', (_req: Request, res: Response) => {
  setRunning(false);
  createLog({ action: 'schedule', message: 'Scheduler paused' });
  res.json({ running: false });
});

/**
 * POST /api/state/resume - Resume the scheduler
 */
router.post('/resume', (_req: Request, res: Response) => {
  setRunning(true);
  createLog({ action: 'schedule', message: 'Scheduler resumed' });
  res.json({ running: true });
});

/**
 * POST /api/state/run - Process due commits (manual trigger)
 */
router.post('/run', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isRunning()) {
      res.json({ processed: 0, message: 'Scheduler is paused' });
      return;
    }

    const now = new Date();
    const pendingCommits = getPendingCommits();

    // Filter to commits that are due
    const dueCommits = pendingCommits.filter((c) => {
      if (!c.scheduled_at) return false;
      return new Date(c.scheduled_at) <= now;
    });

    let processed = 0;
    const results: Array<{ id: number; success: boolean; error?: string }> = [];

    for (const commit of dueCommits) {
      const result = await processCommit(commit);
      results.push({ id: commit.id, ...result });

      if (result.success) {
        processed++;
      }
    }

    // Update last run time
    setState('last_run', now.toISOString());

    res.json({
      processed,
      total: dueCommits.length,
      results,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

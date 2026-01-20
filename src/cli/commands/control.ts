/**
 * Control commands - pause, resume, run
 */

import { Command } from 'commander';
import {
  initDb,
  isRunning,
  setRunning,
  setState,
  getPendingCommits,
  getFeatureById,
  getProjectById,
  updateCommit,
  markCommitDone,
  markCommitFailed,
  createLog,
} from '../../core/db.js';
import { cherryPick, push, checkout, getCurrentBranch } from '../../core/git.js';
import { copyCommit } from '../../core/patcher.js';

export const pauseCommand = new Command('pause')
  .description('Pause the scheduler')
  .option('--db <path>', 'Path to database file')
  .action((options) => {
    initDb(options.db);

    if (!isRunning()) {
      console.log('Scheduler is already paused.');
      return;
    }

    setRunning(false);
    createLog({ action: 'schedule', message: 'Scheduler paused via CLI' });
    console.log('Scheduler paused.');
  });

export const resumeCommand = new Command('resume')
  .description('Resume the scheduler')
  .option('--db <path>', 'Path to database file')
  .action((options) => {
    initDb(options.db);

    if (isRunning()) {
      console.log('Scheduler is already running.');
      return;
    }

    setRunning(true);
    createLog({ action: 'schedule', message: 'Scheduler resumed via CLI' });
    console.log('Scheduler resumed.');
  });

export const runCommand = new Command('run')
  .description('Process due commits now')
  .option('--db <path>', 'Path to database file')
  .option('--force', 'Process even if scheduler is paused')
  .option('--all', 'Process all pending commits regardless of schedule')
  .action(async (options) => {
    initDb(options.db);

    const running = isRunning();

    if (!running && !options.force) {
      console.log('Scheduler is paused. Use --force to run anyway.');
      return;
    }

    const now = new Date();
    let pendingCommits = getPendingCommits();

    // Filter to due commits unless --all
    if (!options.all) {
      pendingCommits = pendingCommits.filter((c) => {
        if (!c.scheduled_at) return false;
        return new Date(c.scheduled_at) <= now;
      });
    }

    if (pendingCommits.length === 0) {
      console.log('No commits due for processing.');
      return;
    }

    console.log(`Processing ${pendingCommits.length} commits...\n`);

    let processed = 0;
    let failed = 0;

    for (const commit of pendingCommits) {
      const feature = getFeatureById(commit.feature_id);
      if (!feature) {
        console.log(`  ✗ ${commit.hash.substring(0, 7)} - Feature not found`);
        failed++;
        continue;
      }

      const sourceProject = getProjectById(feature.source_project_id);
      const targetProject = getProjectById(feature.target_project_id);

      if (!sourceProject || !targetProject) {
        console.log(`  ✗ ${commit.hash.substring(0, 7)} - Project not found`);
        failed++;
        continue;
      }

      process.stdout.write(`  ⟳ ${commit.hash.substring(0, 7)} - ${commit.message.split('\n')[0]?.substring(0, 40)}...`);

      updateCommit(commit.id, { status: 'in_progress' });

      try {
        let newHash: string | undefined;

        if (sourceProject.id === targetProject.id) {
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
          const result = await copyCommit(sourceProject.path, targetProject.path, commit.hash);
          if (!result.success) {
            throw new Error(result.error || 'Patch failed');
          }
          newHash = result.newHash;
        }

        const pushResult = await push(targetProject.path, feature.target_branch);
        if (!pushResult.success) {
          throw new Error(pushResult.error || 'Push failed');
        }

        markCommitDone(commit.id, newHash || commit.hash);
        createLog({
          commit_id: commit.id,
          action: 'push',
          message: `Pushed to ${feature.target_branch}`,
        });

        console.log(' \x1b[32m✓\x1b[0m');
        processed++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        markCommitFailed(commit.id, message);
        createLog({
          commit_id: commit.id,
          action: 'fail',
          message,
        });

        console.log(` \x1b[31m✗\x1b[0m ${message}`);
        failed++;
      }
    }

    setState('last_run', now.toISOString());

    console.log('');
    console.log(`Processed: ${processed}, Failed: ${failed}`);
  });

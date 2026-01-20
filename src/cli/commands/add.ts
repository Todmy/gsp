/**
 * add command - Add commits to queue
 */

import { Command } from 'commander';
import {
  initDb,
  getAllProjects,
  getProjectById,
  getAllFeatures,
  createFeature,
  createCommit,
  createLog,
} from '../../core/db.js';
import { getNewCommits, getDiff, getLinesChanged } from '../../core/git.js';
import { estimateDuration } from '../../core/estimator.js';
import { scheduleCommits, getWorkConfig } from '../../core/scheduler.js';

export const addCommand = new Command('add')
  .description('Add commits to the queue')
  .option('--db <path>', 'Path to database file')
  .option('--project <id>', 'Source project ID')
  .option('--source <branch>', 'Source branch')
  .option('--target <branch>', 'Target branch')
  .option('--feature <name>', 'Feature name (creates new if not exists)')
  .option('--start <datetime>', 'Start time for scheduling')
  .option('--all', 'Add all new commits')
  .option('--commits <hashes>', 'Comma-separated list of commit hashes')
  .option('--json', 'Output as JSON')
  .action(async (options) => {
    initDb(options.db);

    // Validate required options
    if (!options.project) {
      const projects = getAllProjects();
      if (projects.length === 0) {
        console.error('No projects found. Add a project first via the API.');
        process.exit(1);
      }
      console.error('Required: --project <id>');
      console.log('\nAvailable projects:');
      for (const p of projects) {
        console.log(`  ${p.id}: ${p.name} (${p.path})`);
      }
      process.exit(1);
    }

    const projectId = parseInt(options.project, 10);
    const project = getProjectById(projectId);

    if (!project) {
      console.error(`Project not found: ${projectId}`);
      process.exit(1);
    }

    if (!options.source || !options.target) {
      console.error('Required: --source <branch> --target <branch>');
      process.exit(1);
    }

    // Get or create feature
    let feature = getAllFeatures().find(
      (f) =>
        f.source_project_id === projectId &&
        f.source_branch === options.source &&
        f.target_branch === options.target
    );

    if (!feature) {
      const featureName = options.feature || `${options.source} → ${options.target}`;
      feature = createFeature({
        name: featureName,
        color: '#3B82F6',
        source_project_id: projectId,
        source_branch: options.source,
        target_project_id: projectId,
        target_branch: options.target,
      });

      if (!options.json) {
        console.log(`Created feature: ${feature.name}`);
      }
    }

    // Get new commits
    let commits;
    try {
      commits = await getNewCommits(project.path, options.source, options.target);
    } catch (error) {
      console.error(`Failed to get commits: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }

    if (commits.length === 0) {
      if (!options.json) {
        console.log('No new commits to add.');
      } else {
        console.log('[]');
      }
      return;
    }

    // Filter commits if specific hashes provided
    if (options.commits) {
      const hashes = options.commits.split(',').map((h: string) => h.trim());
      commits = commits.filter((c) => hashes.includes(c.hash) || hashes.includes(c.hash.substring(0, 7)));
    }

    if (!options.all && !options.commits) {
      if (!options.json) {
        console.log(`\nFound ${commits.length} new commits:`);
        for (const c of commits) {
          console.log(`  ${c.hash.substring(0, 7)} ${c.message.split('\n')[0]}`);
        }
        console.log('\nUse --all to add all commits or --commits <hashes> to select specific ones.');
      }
      return;
    }

    // Schedule and create commits
    const startTime = options.start ? new Date(options.start) : new Date();
    const created = [];
    const durations: number[] = [];

    // Fetch diffs and estimate durations
    for (const commit of commits) {
      let linesChanged = 0;
      let diff: string | undefined;

      try {
        diff = await getDiff(project.path, commit.hash);
        linesChanged = await getLinesChanged(project.path, commit.hash);
      } catch {
        // Ignore errors
      }

      const duration = estimateDuration(linesChanged);
      durations.push(duration);

      created.push({
        ...commit,
        diff,
        linesChanged,
        duration,
      });
    }

    // Calculate scheduled times
    const scheduledTimes = scheduleCommits(startTime, durations, getWorkConfig());

    // Create commits in database
    const results = [];
    let previousCommitId: number | undefined;

    for (let i = 0; i < created.length; i++) {
      const commit = created[i];
      const scheduledAt = scheduledTimes[i];

      if (!commit || !scheduledAt) continue;

      const dbCommit = createCommit({
        feature_id: feature.id,
        hash: commit.hash,
        message: commit.message,
        diff: commit.diff,
        lines_changed: commit.linesChanged,
        duration_minutes: commit.duration,
        scheduled_at: scheduledAt.toISOString(),
        parent_commit_id: previousCommitId,
      });

      createLog({
        commit_id: dbCommit.id,
        action: 'schedule',
        message: `Scheduled for ${scheduledAt.toISOString()}`,
      });

      results.push(dbCommit);
      previousCommitId = dbCommit.id;
    }

    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(`\nAdded ${results.length} commits to queue:`);
      for (const r of results) {
        const scheduled = r.scheduled_at ? new Date(r.scheduled_at).toLocaleString() : '-';
        console.log(`  ${r.hash.substring(0, 7)} → ${scheduled}`);
      }
      console.log('');
    }
  });

/**
 * list command - List queued commits
 */

import { Command } from 'commander';
import { initDb, getAllCommits, getFeatureById } from '../../core/db.js';
import type { CommitStatus } from '../../core/types.js';

const STATUS_COLORS: Record<CommitStatus, string> = {
  pending: '\x1b[33m',    // yellow
  in_progress: '\x1b[36m', // cyan
  done: '\x1b[32m',        // green
  failed: '\x1b[31m',      // red
  skipped: '\x1b[90m',     // gray
};

const RESET = '\x1b[0m';

function formatStatus(status: CommitStatus): string {
  const color = STATUS_COLORS[status] || '';
  return `${color}${status.padEnd(11)}${RESET}`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.substring(0, maxLen - 3) + '...';
}

export const listCommand = new Command('list')
  .description('List queued commits')
  .option('--db <path>', 'Path to database file')
  .option('-s, --status <status>', 'Filter by status (pending, done, failed, skipped)')
  .option('-a, --all', 'Show all commits including done')
  .option('--json', 'Output as JSON')
  .action((options) => {
    initDb(options.db);

    let commits = getAllCommits();

    // Filter by status
    if (options.status) {
      commits = commits.filter((c) => c.status === options.status);
    } else if (!options.all) {
      // By default, hide done commits
      commits = commits.filter((c) => c.status !== 'done');
    }

    if (options.json) {
      console.log(JSON.stringify(commits, null, 2));
      return;
    }

    if (commits.length === 0) {
      console.log('\nNo commits in queue.\n');
      return;
    }

    console.log('');
    console.log('Queued Commits');
    console.log('==============');
    console.log('');

    // Header
    console.log(
      '  #  │ Status      │ Duration │ Scheduled           │ Feature      │ Message'
    );
    console.log(
      '─────┼─────────────┼──────────┼─────────────────────┼──────────────┼─────────────────────────────'
    );

    for (const commit of commits) {
      const feature = getFeatureById(commit.feature_id);
      const featureName = truncate(feature?.name || 'Unknown', 12);

      const scheduled = commit.scheduled_at
        ? new Date(commit.scheduled_at).toLocaleString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '-';

      const message = truncate(commit.message.split('\n')[0] || '', 30);
      const duration = formatDuration(commit.duration_minutes);

      console.log(
        `  ${String(commit.order_index).padStart(2)} │ ${formatStatus(commit.status)} │ ${duration.padStart(8)} │ ${scheduled.padEnd(19)} │ ${featureName.padEnd(12)} │ ${message}`
      );
    }

    console.log('');
    console.log(`Total: ${commits.length} commits`);
    console.log('');
  });

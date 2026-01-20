/**
 * status command - Show queue status
 */

import { Command } from 'commander';
import { initDb, isRunning, getState, getPendingCommits, getNextScheduledCommit } from '../../core/db.js';

export const statusCommand = new Command('status')
  .description('Show scheduler status')
  .option('--db <path>', 'Path to database file')
  .action((options) => {
    initDb(options.db);

    const running = isRunning();
    const lastRun = getState('last_run');
    const pending = getPendingCommits();
    const nextCommit = getNextScheduledCommit();

    console.log('');
    console.log('GSP Status');
    console.log('==========');
    console.log('');
    console.log(`  Scheduler:  ${running ? '\x1b[32mRunning\x1b[0m' : '\x1b[33mPaused\x1b[0m'}`);
    console.log(`  Pending:    ${pending.length} commits`);

    if (nextCommit?.scheduled_at) {
      const scheduled = new Date(nextCommit.scheduled_at);
      console.log(`  Next push:  ${scheduled.toLocaleString()}`);
    } else {
      console.log('  Next push:  No commits scheduled');
    }

    if (lastRun) {
      const lastRunDate = new Date(lastRun);
      console.log(`  Last run:   ${lastRunDate.toLocaleString()}`);
    }

    console.log('');
  });

/**
 * import command - Import from old gsp JSON format
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import {
  initDb,
  createProject,
  getProjectByPath,
  createFeature,
  createCommit,
} from '../../core/db.js';
import { calculateNextPushTime, getWorkConfig } from '../../core/scheduler.js';
import type { Project } from '../../core/types.js';

interface OldGspCommit {
  hash: string;
  message: string;
  branch?: string;
  repo?: string;
  duration?: number;
  scheduled?: string;
}

interface OldGspQueue {
  commits?: OldGspCommit[];
  queue?: OldGspCommit[];
}

export const importCommand = new Command('import')
  .description('Import commits from old gsp JSON format')
  .argument('<file>', 'Path to the old gsp queue.json file')
  .option('--db <path>', 'Path to database file')
  .option('--dry-run', 'Show what would be imported without making changes')
  .option('--project <path>', 'Override project path for all commits')
  .option('--branch <name>', 'Override branch for all commits')
  .action(async (file: string, options) => {
    initDb(options.db);

    // Read and parse the JSON file
    const filePath = path.resolve(file);
    if (!fs.existsSync(filePath)) {
      console.error(`File not found: ${filePath}`);
      process.exit(1);
    }

    let data: OldGspQueue;
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      data = JSON.parse(content) as OldGspQueue;
    } catch (err) {
      console.error('Failed to parse JSON file:', err instanceof Error ? err.message : err);
      process.exit(1);
    }

    const commits = data.commits || data.queue || [];
    if (commits.length === 0) {
      console.log('No commits found in the file');
      return;
    }

    console.log(`Found ${commits.length} commits to import`);

    if (options.dryRun) {
      console.log('\n[DRY RUN] Would import:');
      for (const commit of commits) {
        console.log(`  - ${commit.hash.substring(0, 7)} ${commit.message}`);
        console.log(`    repo: ${options.project || commit.repo || '(unknown)'}`);
        console.log(`    branch: ${options.branch || commit.branch || 'main'}`);
      }
      return;
    }

    // Group commits by repo/branch
    const groups = new Map<string, OldGspCommit[]>();
    for (const commit of commits) {
      const repoPath = options.project || commit.repo || process.cwd();
      const branch = options.branch || commit.branch || 'main';
      const key = `${repoPath}:${branch}`;

      const list = groups.get(key) || [];
      list.push(commit);
      groups.set(key, list);
    }

    let importedCount = 0;
    const config = getWorkConfig();

    for (const [key, groupCommits] of groups) {
      const [repoPath, branch] = key.split(':') as [string, string];

      // Get or create project
      let project: Project | undefined = getProjectByPath(repoPath);
      if (!project) {
        const projectName = path.basename(repoPath);
        project = createProject({
          name: projectName,
          path: repoPath,
        });
        console.log(`Created project: ${projectName}`);
      }

      // Create a feature for this import
      const featureName = `import-${new Date().toISOString().split('T')[0]}`;
      const feature = createFeature({
        name: featureName,
        color: '#6366f1',
        source_project_id: project.id,
        source_branch: branch,
        target_project_id: project.id,
        target_branch: branch,
      });
      console.log(`Created feature: ${featureName}`);

      // Import commits
      let lastScheduledTime = new Date();
      let parentCommitId: number | undefined;

      for (const commit of groupCommits) {
        const duration = commit.duration || 15;

        // Calculate scheduled time
        let scheduledAt: Date;
        if (commit.scheduled) {
          scheduledAt = new Date(commit.scheduled);
        } else {
          scheduledAt = calculateNextPushTime(lastScheduledTime, duration, config);
        }

        const created = createCommit({
          feature_id: feature.id,
          hash: commit.hash,
          message: commit.message,
          duration_minutes: duration,
          scheduled_at: scheduledAt.toISOString(),
          parent_commit_id: parentCommitId,
        });

        console.log(`  Imported: ${commit.hash.substring(0, 7)} ${commit.message.substring(0, 50)}`);

        lastScheduledTime = scheduledAt;
        parentCommitId = created.id;
        importedCount++;
      }
    }

    console.log(`\nSuccessfully imported ${importedCount} commits`);
  });

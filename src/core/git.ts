/**
 * Git operations using simple-git
 */

import simpleGit, { SimpleGit, LogResult, DiffResult } from 'simple-git';
import { GitError, GitConflictError } from './errors.js';
import type { CommitInfo, DiffStats, PushResult, CherryPickResult } from './types.js';

/**
 * Get a simple-git instance for a repository
 */
function getGit(repoPath: string): SimpleGit {
  return simpleGit(repoPath);
}

/**
 * Get commit log from a repository
 */
export async function getCommitLog(
  repoPath: string,
  branch: string,
  count = 50
): Promise<CommitInfo[]> {
  try {
    const git = getGit(repoPath);
    const log: LogResult = await git.log({
      maxCount: count,
      from: branch,
    });

    return log.all.map((entry) => ({
      hash: entry.hash,
      message: entry.message,
      author: entry.author_name,
      date: entry.date,
      body: entry.body,
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get commit log: ${message}`, 'log', repoPath);
  }
}

/**
 * Get commits that are in source branch but not in target branch
 */
export async function getNewCommits(
  repoPath: string,
  sourceBranch: string,
  targetBranch: string
): Promise<CommitInfo[]> {
  try {
    const git = getGit(repoPath);

    // Get commits in source that are not in target
    const log = await git.log({
      from: targetBranch,
      to: sourceBranch,
    });

    return log.all.map((entry) => ({
      hash: entry.hash,
      message: entry.message,
      author: entry.author_name,
      date: entry.date,
      body: entry.body,
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get new commits: ${message}`, 'log', repoPath);
  }
}

/**
 * Get commits that are on local branch but not pushed to remote
 */
export async function getUnpushedCommits(
  repoPath: string,
  branch: string,
  remote = 'origin'
): Promise<CommitInfo[]> {
  try {
    const git = getGit(repoPath);

    // First fetch to ensure we have latest remote state
    try {
      await git.fetch(remote);
    } catch {
      // Ignore fetch errors - remote might not be configured
    }

    // Get commits on local branch not on remote
    // git log origin/branch..branch
    const remoteBranch = `${remote}/${branch}`;
    const log = await git.log({
      from: remoteBranch,
      to: branch,
    });

    return log.all.map((entry) => ({
      hash: entry.hash,
      message: entry.message,
      author: entry.author_name,
      date: entry.date,
      body: entry.body,
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // If remote branch doesn't exist, fall back to showing all local commits
    if (message.includes('unknown revision') || message.includes('bad revision')) {
      return getCommitLog(repoPath, branch, 50);
    }
    throw new GitError(`Failed to get unpushed commits: ${message}`, 'log', repoPath);
  }
}

/**
 * Get diff for a specific commit
 */
export async function getDiff(
  repoPath: string,
  hash: string
): Promise<string> {
  try {
    const git = getGit(repoPath);
    const diff = await git.show([hash, '--format=', '--patch']);
    return diff;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get diff: ${message}`, 'diff', repoPath);
  }
}

/**
 * Get diff statistics for a commit
 */
export async function getDiffStats(
  repoPath: string,
  hash: string
): Promise<DiffStats> {
  try {
    const git = getGit(repoPath);
    const result: DiffResult = await git.diffSummary([`${hash}^`, hash]);

    return {
      insertions: result.insertions,
      deletions: result.deletions,
      files: result.files.length,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get diff stats: ${message}`, 'diff', repoPath);
  }
}

/**
 * Get total lines changed for a commit (insertions + deletions)
 */
export async function getLinesChanged(
  repoPath: string,
  hash: string
): Promise<number> {
  const stats = await getDiffStats(repoPath, hash);
  return stats.insertions + stats.deletions;
}

/**
 * Get list of branches in a repository
 */
export async function getBranches(
  repoPath: string
): Promise<string[]> {
  try {
    const git = getGit(repoPath);
    const branches = await git.branchLocal();
    return branches.all;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get branches: ${message}`, 'branch', repoPath);
  }
}

/**
 * Get current branch name
 */
export async function getCurrentBranch(
  repoPath: string
): Promise<string> {
  try {
    const git = getGit(repoPath);
    const branches = await git.branchLocal();
    return branches.current;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to get current branch: ${message}`, 'branch', repoPath);
  }
}

/**
 * Checkout a branch
 */
export async function checkout(
  repoPath: string,
  branch: string
): Promise<void> {
  try {
    const git = getGit(repoPath);
    await git.checkout(branch);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to checkout branch ${branch}: ${message}`, 'checkout', repoPath);
  }
}

/**
 * Cherry-pick a commit
 */
export async function cherryPick(
  repoPath: string,
  hash: string
): Promise<CherryPickResult> {
  try {
    const git = getGit(repoPath);

    // Store current HEAD before cherry-pick
    await git.raw(['cherry-pick', hash]);

    // Get the new commit hash
    const log = await git.log({ maxCount: 1 });
    const newHash = log.latest?.hash;

    return {
      success: true,
      newHash,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // Check if it's a conflict
    if (message.includes('conflict') || message.includes('CONFLICT')) {
      const git = getGit(repoPath);
      // Get list of conflicted files
      const status = await git.status();
      const conflictFiles = status.conflicted;

      // Abort the cherry-pick
      try {
        await git.raw(['cherry-pick', '--abort']);
      } catch {
        // Ignore abort errors
      }

      throw new GitConflictError(hash, conflictFiles, repoPath);
    }

    throw new GitError(`Failed to cherry-pick ${hash}: ${message}`, 'cherry-pick', repoPath);
  }
}

/**
 * Push to remote
 */
export async function push(
  repoPath: string,
  branch: string,
  remote = 'origin'
): Promise<PushResult> {
  try {
    const git = getGit(repoPath);
    await git.push(remote, branch);

    return {
      success: true,
      branch,
      remote,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      branch,
      remote,
      error: message,
    };
  }
}

/**
 * Pull from remote
 */
export async function pull(
  repoPath: string,
  branch: string,
  remote = 'origin'
): Promise<void> {
  try {
    const git = getGit(repoPath);
    await git.pull(remote, branch);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to pull ${remote}/${branch}: ${message}`, 'pull', repoPath);
  }
}

/**
 * Fetch from remote
 */
export async function fetch(
  repoPath: string,
  remote = 'origin'
): Promise<void> {
  try {
    const git = getGit(repoPath);
    await git.fetch(remote);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to fetch from ${remote}: ${message}`, 'fetch', repoPath);
  }
}

/**
 * Check if repository is clean (no uncommitted changes)
 */
export async function isClean(
  repoPath: string
): Promise<boolean> {
  try {
    const git = getGit(repoPath);
    const status = await git.status();
    return status.isClean();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GitError(`Failed to check status: ${message}`, 'status', repoPath);
  }
}

/**
 * Get remote URL
 */
export async function getRemoteUrl(
  repoPath: string,
  remote = 'origin'
): Promise<string | null> {
  try {
    const git = getGit(repoPath);
    const remotes = await git.getRemotes(true);
    const found = remotes.find((r) => r.name === remote);
    return found?.refs.fetch || null;
  } catch (error) {
    return null;
  }
}

/**
 * Check if a path is a git repository
 */
export async function isGitRepo(path: string): Promise<boolean> {
  try {
    const git = getGit(path);
    await git.status();
    return true;
  } catch {
    return false;
  }
}

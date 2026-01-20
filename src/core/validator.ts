/**
 * Order validation for commits
 *
 * Ensures commits within a feature maintain git order.
 * A commit cannot be moved before its parent commit.
 */

import { getCommitById, getCommitsByFeature } from './db.js';
import type { QueuedCommit } from './types.js';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Check if a commit can be moved to a new position
 */
export function canReorderCommit(
  commitId: number,
  newOrderIndex: number
): ValidationResult {
  const commit = getCommitById(commitId);
  if (!commit) {
    return { valid: false, error: 'Commit not found' };
  }

  // Get all commits in the same feature
  const featureCommits = getCommitsByFeature(commit.feature_id);

  // Build parent-child relationships
  const childrenMap = new Map<number, number[]>();
  const parentMap = new Map<number, number | null>();

  for (const c of featureCommits) {
    parentMap.set(c.id, c.parent_commit_id);
    if (c.parent_commit_id) {
      const children = childrenMap.get(c.parent_commit_id) || [];
      children.push(c.id);
      childrenMap.set(c.parent_commit_id, children);
    }
  }

  // Get all ancestors of the commit
  const ancestors = new Set<number>();
  let currentParentId = commit.parent_commit_id;
  while (currentParentId) {
    ancestors.add(currentParentId);
    const parent = featureCommits.find((c) => c.id === currentParentId);
    currentParentId = parent?.parent_commit_id ?? null;
  }

  // Get all descendants of the commit
  const descendants = new Set<number>();
  const queue = [commitId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenMap.get(current) || [];
    for (const childId of children) {
      if (childId !== commitId) {
        descendants.add(childId);
        queue.push(childId);
      }
    }
  }

  // Find commits at the new position
  const commitsAtOrAfterNewIndex = featureCommits.filter(
    (c) => c.id !== commitId && c.order_index >= newOrderIndex
  );
  const commitsBeforeNewIndex = featureCommits.filter(
    (c) => c.id !== commitId && c.order_index < newOrderIndex
  );

  // Check: Cannot move before any ancestor
  for (const c of commitsAtOrAfterNewIndex) {
    if (ancestors.has(c.id)) {
      return {
        valid: false,
        error: `Cannot move commit before its parent commit`,
      };
    }
  }

  // Check: Cannot move after any descendant
  for (const c of commitsBeforeNewIndex) {
    if (descendants.has(c.id)) {
      return {
        valid: false,
        error: `Cannot move commit after its child commit`,
      };
    }
  }

  return { valid: true };
}

/**
 * Check if commits can be added in the specified order
 */
export function validateCommitOrder(
  commits: Array<{ hash: string; parent_commit_id?: number }>
): ValidationResult {
  const hashToIndex = new Map<string, number>();

  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];
    if (commit) {
      hashToIndex.set(commit.hash, i);
    }
  }

  // For now, we trust the order provided by git log
  // More sophisticated validation could be added here

  return { valid: true };
}

/**
 * Get valid drop targets for a commit (for drag-drop UI)
 */
export function getValidDropTargets(commitId: number): number[] {
  const commit = getCommitById(commitId);
  if (!commit) return [];

  const featureCommits = getCommitsByFeature(commit.feature_id);
  const validTargets: number[] = [];

  for (let i = 0; i <= featureCommits.length; i++) {
    const result = canReorderCommit(commitId, i);
    if (result.valid) {
      validTargets.push(i);
    }
  }

  return validTargets;
}

/**
 * Check if a commit's parent is completed (for push validation)
 */
export function canPushCommit(commitId: number): ValidationResult {
  const commit = getCommitById(commitId);
  if (!commit) {
    return { valid: false, error: 'Commit not found' };
  }

  if (!commit.parent_commit_id) {
    // No parent, can push
    return { valid: true };
  }

  const parent = getCommitById(commit.parent_commit_id);
  if (!parent) {
    // Parent not found, assume it's ok (might have been deleted)
    return { valid: true };
  }

  if (parent.status !== 'done') {
    return {
      valid: false,
      error: `Parent commit "${parent.message.substring(0, 50)}..." must be pushed first`,
    };
  }

  return { valid: true };
}

/**
 * Sort commits respecting parent-child order within each feature
 */
export function sortCommitsByDependency(commits: QueuedCommit[]): QueuedCommit[] {
  // Group by feature
  const byFeature = new Map<number, QueuedCommit[]>();
  for (const commit of commits) {
    const list = byFeature.get(commit.feature_id) || [];
    list.push(commit);
    byFeature.set(commit.feature_id, list);
  }

  // Sort each feature group by dependency order
  const sortedByFeature: QueuedCommit[][] = [];
  for (const [, featureCommits] of byFeature) {
    const sorted = topologicalSort(featureCommits);
    sortedByFeature.push(sorted);
  }

  // Interleave by scheduled_at
  return interleaveBySchedule(sortedByFeature);
}

/**
 * Topological sort of commits within a feature
 */
function topologicalSort(commits: QueuedCommit[]): QueuedCommit[] {
  const result: QueuedCommit[] = [];
  const visited = new Set<number>();
  const idToCommit = new Map<number, QueuedCommit>();

  for (const c of commits) {
    idToCommit.set(c.id, c);
  }

  function visit(commit: QueuedCommit): void {
    if (visited.has(commit.id)) return;

    // Visit parent first
    if (commit.parent_commit_id) {
      const parent = idToCommit.get(commit.parent_commit_id);
      if (parent) {
        visit(parent);
      }
    }

    visited.add(commit.id);
    result.push(commit);
  }

  for (const commit of commits) {
    visit(commit);
  }

  return result;
}

/**
 * Interleave commits from multiple features by scheduled time
 */
function interleaveBySchedule(featureGroups: QueuedCommit[][]): QueuedCommit[] {
  // Flatten with tracking
  const all: Array<{ commit: QueuedCommit; featureIndex: number; indexInFeature: number }> = [];

  for (let fi = 0; fi < featureGroups.length; fi++) {
    const group = featureGroups[fi];
    if (group) {
      for (let ci = 0; ci < group.length; ci++) {
        const commit = group[ci];
        if (commit) {
          all.push({ commit, featureIndex: fi, indexInFeature: ci });
        }
      }
    }
  }

  // Sort by scheduled_at, then by original order
  all.sort((a, b) => {
    const aTime = a.commit.scheduled_at ? new Date(a.commit.scheduled_at).getTime() : Infinity;
    const bTime = b.commit.scheduled_at ? new Date(b.commit.scheduled_at).getTime() : Infinity;

    if (aTime !== bTime) return aTime - bTime;
    return a.commit.order_index - b.commit.order_index;
  });

  return all.map((item) => item.commit);
}

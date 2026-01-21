/**
 * Commits hook - fetch and mutate commit queue
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost, apiPatch, apiDelete } from './useApi';
import type { QueuedCommit, UpdateCommitInput } from '@core/types';

interface UseCommitsResult {
  commits: QueuedCommit[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  runCommit: (id: number) => Promise<void>;
  skipCommit: (id: number) => Promise<void>;
  retryCommit: (id: number) => Promise<void>;
  deleteCommit: (id: number) => Promise<void>;
  updateCommit: (id: number, updates: UpdateCommitInput) => Promise<void>;
  reorderCommit: (id: number, newIndex: number) => Promise<void>;
}

export function useCommits(autoRefresh = true): UseCommitsResult {
  const [commits, setCommits] = useState<QueuedCommit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<QueuedCommit[]>('/commits');
      setCommits(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch commits');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    if (autoRefresh) {
      const interval = setInterval(refresh, 60000); // Refresh every minute
      return () => clearInterval(interval);
    }
    return undefined;
  }, [refresh, autoRefresh]);

  const runCommit = useCallback(async (id: number) => {
    try {
      await apiPost<QueuedCommit>(`/commits/${id}/run`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run commit');
      throw err;
    }
  }, [refresh]);

  const skipCommit = useCallback(async (id: number) => {
    try {
      await apiPost<QueuedCommit>(`/commits/${id}/skip`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to skip commit');
      throw err;
    }
  }, [refresh]);

  const retryCommit = useCallback(async (id: number) => {
    try {
      await apiPost<QueuedCommit>(`/commits/${id}/retry`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry commit');
      throw err;
    }
  }, [refresh]);

  const deleteCommit = useCallback(async (id: number) => {
    try {
      await apiDelete(`/commits/${id}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete commit');
      throw err;
    }
  }, [refresh]);

  const updateCommit = useCallback(async (id: number, updates: UpdateCommitInput) => {
    try {
      const result = await apiPatch<{ commit: QueuedCommit; commits: QueuedCommit[] }>(`/commits/${id}`, updates);
      // Update with full list since rescheduling may have changed other commits
      setCommits(result.commits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update commit');
      throw err;
    }
  }, []);

  const reorderCommit = useCallback(async (id: number, newIndex: number) => {
    try {
      const result = await apiPost<QueuedCommit[]>('/commits/reorder', {
        commit_id: id,
        new_order_index: newIndex,
      });
      setCommits(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder commit');
      throw err;
    }
  }, []);

  return {
    commits,
    loading,
    error,
    refresh,
    runCommit,
    skipCommit,
    retryCommit,
    deleteCommit,
    updateCommit,
    reorderCommit,
  };
}

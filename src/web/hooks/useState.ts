/**
 * State hook - scheduler state management
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost } from './useApi';
import type { AppState } from '@core/types';

interface UseStateResult {
  state: AppState | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  run: () => Promise<{ processed: number; total: number }>;
}

export function useSchedulerState(autoRefresh = true): UseStateResult {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<AppState>('/state');
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch state');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    if (autoRefresh) {
      const interval = setInterval(refresh, 30000); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
    return undefined;
  }, [refresh, autoRefresh]);

  const pause = useCallback(async () => {
    try {
      await apiPost('/state/pause');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pause scheduler');
      throw err;
    }
  }, [refresh]);

  const resume = useCallback(async () => {
    try {
      await apiPost('/state/resume');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resume scheduler');
      throw err;
    }
  }, [refresh]);

  const run = useCallback(async () => {
    try {
      const result = await apiPost<{ processed: number; total: number }>('/state/run');
      await refresh();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run scheduler');
      throw err;
    }
  }, [refresh]);

  return {
    state,
    loading,
    error,
    refresh,
    pause,
    resume,
    run,
  };
}

/**
 * Config hook - fetch and update configuration
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPatch } from './useApi';
import type { WorkConfig, EstimatorConfig } from '@core/types';

type AppConfig = WorkConfig & EstimatorConfig;

interface UseConfigResult {
  config: AppConfig | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  updateConfig: (updates: Partial<AppConfig>) => Promise<void>;
}

export function useConfig(): UseConfigResult {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<AppConfig>('/config');
      setConfig(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch config');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const updateConfig = useCallback(async (updates: Partial<AppConfig>) => {
    try {
      const data = await apiPatch<AppConfig>('/config', updates);
      setConfig(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update config');
      throw err;
    }
  }, []);

  return {
    config,
    loading,
    error,
    refresh,
    updateConfig,
  };
}

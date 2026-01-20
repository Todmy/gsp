/**
 * Features hook - fetch and manage features
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost, apiPatch, apiDelete } from './useApi';
import type { Feature, CreateFeatureInput } from '@core/types';

interface UseFeaturesResult {
  features: Feature[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createFeature: (input: CreateFeatureInput) => Promise<Feature>;
  updateFeature: (id: number, updates: Partial<CreateFeatureInput>) => Promise<Feature>;
  deleteFeature: (id: number) => Promise<void>;
}

export function useFeatures(): UseFeaturesResult {
  const [features, setFeatures] = useState<Feature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<Feature[]>('/features');
      setFeatures(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch features');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createFeature = useCallback(async (input: CreateFeatureInput): Promise<Feature> => {
    const feature = await apiPost<Feature>('/features', input);
    await refresh();
    return feature;
  }, [refresh]);

  const updateFeature = useCallback(async (id: number, updates: Partial<CreateFeatureInput>): Promise<Feature> => {
    const feature = await apiPatch<Feature>(`/features/${id}`, updates);
    await refresh();
    return feature;
  }, [refresh]);

  const deleteFeature = useCallback(async (id: number) => {
    await apiDelete(`/features/${id}`);
    await refresh();
  }, [refresh]);

  return {
    features,
    loading,
    error,
    refresh,
    createFeature,
    updateFeature,
    deleteFeature,
  };
}

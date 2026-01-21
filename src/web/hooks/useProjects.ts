/**
 * Projects hook - fetch projects and branches
 */

import { useState, useEffect, useCallback } from 'react';
import { apiGet, apiPost, apiDelete } from './useApi';
import type { Project, CreateProjectInput, CommitInfo } from '@core/types';

interface UseProjectsResult {
  projects: Project[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createProject: (input: CreateProjectInput) => Promise<Project>;
  deleteProject: (id: number) => Promise<void>;
  getBranches: (id: number) => Promise<string[]>;
  getCommits: (id: number, branch: string, count?: number) => Promise<CommitInfo[]>;
  getUnpushedCommits: (id: number, branch: string) => Promise<CommitInfo[]>;
}

export function useProjects(): UseProjectsResult {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await apiGet<Project[]>('/projects');
      setProjects(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch projects');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createProject = useCallback(async (input: CreateProjectInput): Promise<Project> => {
    const project = await apiPost<Project>('/projects', input);
    await refresh();
    return project;
  }, [refresh]);

  const deleteProject = useCallback(async (id: number) => {
    await apiDelete(`/projects/${id}`);
    await refresh();
  }, [refresh]);

  const getBranches = useCallback(async (id: number): Promise<string[]> => {
    return apiGet<string[]>(`/projects/${id}/branches`);
  }, []);

  const getCommits = useCallback(async (id: number, branch: string, count = 50): Promise<CommitInfo[]> => {
    return apiGet<CommitInfo[]>(`/projects/${id}/commits?branch=${encodeURIComponent(branch)}&count=${count}`);
  }, []);

  const getUnpushedCommits = useCallback(async (id: number, branch: string): Promise<CommitInfo[]> => {
    return apiGet<CommitInfo[]>(`/projects/${id}/unpushed?branch=${encodeURIComponent(branch)}`);
  }, []);

  return {
    projects,
    loading,
    error,
    refresh,
    createProject,
    deleteProject,
    getBranches,
    getCommits,
    getUnpushedCommits,
  };
}

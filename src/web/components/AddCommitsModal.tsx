/**
 * AddCommitsModal - Add commits to queue workflow
 */

import React, { useState, useEffect } from 'react';
import { useProjects } from '../hooks/useProjects';
import { useFeatures } from '../hooks/useFeatures';
import { apiPost, apiGet } from '../hooks/useApi';
import type { CommitInfo, QueuedCommit } from '@core/types';

interface AddCommitsModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

function AddCommitsModal({ onClose, onSuccess }: AddCommitsModalProps): React.ReactElement {
  const { projects, createProject, refresh: refreshProjects } = useProjects();
  const { features, createFeature } = useFeatures();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Select project and branches
  const [sourceProjectId, setSourceProjectId] = useState<number | ''>('');
  const [sourceBranches, setSourceBranches] = useState<string[]>([]);
  const [sourceBranch, setSourceBranch] = useState('');

  const [targetProjectId, setTargetProjectId] = useState<number | ''>('');
  const [targetBranches, setTargetBranches] = useState<string[]>([]);
  const [targetBranch, setTargetBranch] = useState('');


  // Step 2: Feature
  const [featureId, setFeatureId] = useState<number | 'new'>('new');
  const [featureName, setFeatureName] = useState('');

  // Step 3: Select commits
  const [availableCommits, setAvailableCommits] = useState<CommitInfo[]>([]);
  const [selectedCommits, setSelectedCommits] = useState<Set<string>>(new Set());
  const [startTime, setStartTime] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5);
    return now.toISOString().slice(0, 16);
  });

  const { getBranches, getCommits, getUnpushedCommits } = useProjects();

  // Load branches when source project changes
  useEffect(() => {
    if (sourceProjectId !== '') {
      setLoading(true);
      getBranches(sourceProjectId)
        .then(setSourceBranches)
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [sourceProjectId, getBranches]);

  // Load branches when target project changes
  useEffect(() => {
    if (targetProjectId !== '') {
      setLoading(true);
      getBranches(targetProjectId)
        .then(setTargetBranches)
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [targetProjectId, getBranches]);

  // Find existing feature
  useEffect(() => {
    if (sourceProjectId !== '' && targetProjectId !== '' && sourceBranch && targetBranch) {
      const existing = features.find(
        (f) =>
          f.source_project_id === sourceProjectId &&
          f.target_project_id === targetProjectId &&
          f.source_branch === sourceBranch &&
          f.target_branch === targetBranch
      );
      if (existing) {
        setFeatureId(existing.id);
      } else {
        setFeatureId('new');
        const sourceProject = projects.find((p) => p.id === sourceProjectId);
        const targetProject = projects.find((p) => p.id === targetProjectId);
        const sourceName = sourceProject?.name || 'source';
        const targetName = targetProject?.name || 'target';
        if (sourceProjectId === targetProjectId) {
          setFeatureName(`${sourceBranch} → ${targetBranch}`);
        } else {
          setFeatureName(`${sourceName}:${sourceBranch} → ${targetName}:${targetBranch}`);
        }
      }
    }
  }, [sourceProjectId, targetProjectId, sourceBranch, targetBranch, features, projects]);

  // Load commits when branches are selected
  const loadCommits = async (): Promise<void> => {
    if (sourceProjectId === '' || !sourceBranch) return;

    setLoading(true);
    setError(null);

    try {
      // Same project + same branch = push to remote (show unpushed commits)
      if (sourceProjectId === targetProjectId && sourceBranch === targetBranch) {
        const unpushed = await getUnpushedCommits(sourceProjectId, sourceBranch);
        setAvailableCommits(unpushed);
      }
      // Same project + different branches = cherry-pick (show commits not in target)
      else if (sourceProjectId === targetProjectId && targetBranch) {
        const sourceCommits = await getCommits(sourceProjectId, sourceBranch, 100);
        const targetCommits = await getCommits(targetProjectId, targetBranch, 100);
        const targetHashes = new Set(targetCommits.map((c) => c.hash));
        const newCommits = sourceCommits.filter((c) => !targetHashes.has(c.hash));
        setAvailableCommits(newCommits);
      }
      // Different projects = cross-repo patch (show all source commits)
      else {
        const sourceCommits = await getCommits(sourceProjectId, sourceBranch, 100);
        setAvailableCommits(sourceCommits);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load commits');
    } finally {
      setLoading(false);
    }
  };

  const handleNext = async (): Promise<void> => {
    if (step === 1) {
      await loadCommits();
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleBack = (): void => {
    setStep(step - 1);
  };

  const toggleCommit = (hash: string): void => {
    const newSelected = new Set(selectedCommits);
    if (newSelected.has(hash)) {
      newSelected.delete(hash);
    } else {
      newSelected.add(hash);
    }
    setSelectedCommits(newSelected);
  };

  const selectAll = (): void => {
    setSelectedCommits(new Set(availableCommits.map((c) => c.hash)));
  };

  const selectNone = (): void => {
    setSelectedCommits(new Set());
  };

  const handleSubmit = async (): Promise<void> => {
    if (selectedCommits.size === 0) {
      setError('Select at least one commit');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Create feature if needed
      let actualFeatureId = featureId;
      if (featureId === 'new' && sourceProjectId !== '' && targetProjectId !== '') {
        const newFeature = await createFeature({
          name: featureName || `${sourceBranch} → ${targetBranch}`,
          color: '#3B82F6',
          source_project_id: sourceProjectId,
          source_branch: sourceBranch,
          target_project_id: targetProjectId,
          target_branch: targetBranch,
        });
        actualFeatureId = newFeature.id;
      }

      // Prepare commits in order (reverse to maintain git order)
      const commitsToAdd = availableCommits
        .filter((c) => selectedCommits.has(c.hash))
        .reverse()
        .map((c) => ({
          feature_id: actualFeatureId,
          hash: c.hash,
          message: c.message,
          duration_minutes: 15, // Will be estimated by API
        }));

      // Create commits
      await apiPost<QueuedCommit[]>(`/commits?start_time=${encodeURIComponent(startTime)}`, commitsToAdd);

      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add commits');
    } finally {
      setLoading(false);
    }
  };

  const handleBrowseProject = async (setProjectFn: (id: number) => void): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      // Open native folder picker
      const { path } = await apiGet<{ path: string }>('/filesystem/pick');

      // Create project with selected path
      const name = path.split('/').pop() || 'Project';
      const project = await createProject({ name, path });
      setProjectFn(project.id);
      await refreshProjects();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add project';
      // Don't show error if user just cancelled
      if (!message.includes('cancelled')) {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  // Allow same branch only if pushing to remote (same project, same branch)
  const canProceedStep1 =
    sourceProjectId !== '' &&
    targetProjectId !== '' &&
    sourceBranch &&
    targetBranch;
  const canProceedStep2 = featureId !== 'new' || featureName.trim() !== '';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Add Commits</h2>
          <button className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        {error && <div className="error">{error}</div>}

        {step === 1 && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              {/* Source */}
              <div>
                <div className="form-group">
                  <label className="form-label">Source Project</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <select
                      className="form-select"
                      style={{ flex: 1 }}
                      value={sourceProjectId}
                      onChange={(e) => {
                        const val = e.target.value ? parseInt(e.target.value, 10) : '';
                        setSourceProjectId(val);
                        // Auto-set target to same project if not set
                        if (targetProjectId === '') setTargetProjectId(val);
                      }}
                    >
                      <option value="">Select project...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() => handleBrowseProject(setSourceProjectId)}
                      disabled={loading}
                      title="Add project from folder"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Source Branch</label>
                  <select
                    className="form-select"
                    value={sourceBranch}
                    onChange={(e) => setSourceBranch(e.target.value)}
                    disabled={sourceBranches.length === 0}
                  >
                    <option value="">Select branch...</option>
                    {sourceBranches.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Target */}
              <div>
                <div className="form-group">
                  <label className="form-label">Target Project</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <select
                      className="form-select"
                      style={{ flex: 1 }}
                      value={targetProjectId}
                      onChange={(e) => setTargetProjectId(e.target.value ? parseInt(e.target.value, 10) : '')}
                    >
                      <option value="">Select project...</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() => handleBrowseProject(setTargetProjectId)}
                      disabled={loading}
                      title="Add project from folder"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Target Branch</label>
                  <select
                    className="form-select"
                    value={targetBranch}
                    onChange={(e) => setTargetBranch(e.target.value)}
                    disabled={targetBranches.length === 0}
                  >
                    <option value="">Select branch...</option>
                    {targetBranches.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {sourceProjectId === targetProjectId && sourceBranch === targetBranch && sourceBranch && (
              <div style={{ padding: '0.5rem', background: '#1e3a5f', borderRadius: '0.25rem', fontSize: '0.875rem', color: '#94a3b8' }}>
                Same branch selected — commits will be pushed to remote origin
              </div>
            )}

            <div className="form-actions">
              <button className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleNext}
                disabled={!canProceedStep1 || loading}
              >
                {loading ? 'Loading...' : 'Next'}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="form-group">
              <label className="form-label">Feature</label>
              <select
                className="form-select"
                value={featureId}
                onChange={(e) => setFeatureId(e.target.value === 'new' ? 'new' : parseInt(e.target.value, 10))}
              >
                <option value="new">Create new feature...</option>
                {features
                  .filter((f) => f.source_project_id === sourceProjectId && f.target_project_id === targetProjectId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>

            {featureId === 'new' && (
              <div className="form-group">
                <label className="form-label">Feature Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={featureName}
                  onChange={(e) => setFeatureName(e.target.value)}
                  placeholder="Enter feature name..."
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Start Time</label>
              <input
                type="datetime-local"
                className="form-input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div className="form-actions">
              <button className="btn btn-secondary" onClick={handleBack}>
                Back
              </button>
              <button
                className="btn btn-primary"
                onClick={handleNext}
                disabled={!canProceedStep2 || loading}
              >
                Next
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ color: '#94a3b8' }}>
                  {availableCommits.length} commits available, {selectedCommits.size} selected
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-small btn-secondary" onClick={selectAll}>
                    Select All
                  </button>
                  <button className="btn btn-small btn-secondary" onClick={selectNone}>
                    Select None
                  </button>
                </div>
              </div>

              <div style={{ maxHeight: '300px', overflowY: 'auto', background: '#0f172a', borderRadius: '0.375rem', padding: '0.5rem' }}>
                {availableCommits.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                    {sourceProjectId === targetProjectId && sourceBranch === targetBranch
                      ? 'No unpushed commits found — all commits already pushed to remote'
                      : 'No new commits found between branches'}
                  </div>
                ) : (
                  availableCommits.map((commit) => (
                    <label
                      key={commit.hash}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.5rem',
                        padding: '0.5rem',
                        cursor: 'pointer',
                        borderBottom: '1px solid #334155',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedCommits.has(commit.hash)}
                        onChange={() => toggleCommit(commit.hash)}
                      />
                      <div>
                        <code style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                          {commit.hash.substring(0, 7)}
                        </code>
                        <div style={{ fontSize: '0.875rem' }}>{commit.message.split('\n')[0]}</div>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div className="form-actions">
              <button className="btn btn-secondary" onClick={handleBack}>
                Back
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={selectedCommits.size === 0 || loading}
              >
                {loading ? 'Adding...' : `Add ${selectedCommits.size} Commits`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default AddCommitsModal;

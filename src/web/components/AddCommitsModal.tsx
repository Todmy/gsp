/**
 * AddCommitsModal - Add commits to queue workflow
 */

import React, { useState, useEffect } from 'react';
import { useProjects } from '../hooks/useProjects';
import { useFeatures } from '../hooks/useFeatures';
import { apiPost } from '../hooks/useApi';
import type { CommitInfo, QueuedCommit } from '@core/types';

interface AddCommitsModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

function AddCommitsModal({ onClose, onSuccess }: AddCommitsModalProps): React.ReactElement {
  const { projects } = useProjects();
  const { features, createFeature } = useFeatures();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Select project and branches
  const [projectId, setProjectId] = useState<number | ''>('');
  const [branches, setBranches] = useState<string[]>([]);
  const [sourceBranch, setSourceBranch] = useState('');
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

  const { getBranches, getCommits } = useProjects();

  // Load branches when project changes
  useEffect(() => {
    if (projectId !== '') {
      setLoading(true);
      getBranches(projectId)
        .then(setBranches)
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [projectId, getBranches]);

  // Find existing feature
  useEffect(() => {
    if (projectId !== '' && sourceBranch && targetBranch) {
      const existing = features.find(
        (f) =>
          f.source_project_id === projectId &&
          f.source_branch === sourceBranch &&
          f.target_branch === targetBranch
      );
      if (existing) {
        setFeatureId(existing.id);
      } else {
        setFeatureId('new');
        setFeatureName(`${sourceBranch} → ${targetBranch}`);
      }
    }
  }, [projectId, sourceBranch, targetBranch, features]);

  // Load commits when branches are selected
  const loadCommits = async (): Promise<void> => {
    if (projectId === '' || !sourceBranch || !targetBranch) return;

    setLoading(true);
    setError(null);

    try {
      // Get commits from source branch
      const sourceCommits = await getCommits(projectId, sourceBranch, 100);
      // Get commits from target branch to filter
      const targetCommits = await getCommits(projectId, targetBranch, 100);
      const targetHashes = new Set(targetCommits.map((c) => c.hash));

      // Filter to commits not in target
      const newCommits = sourceCommits.filter((c) => !targetHashes.has(c.hash));
      setAvailableCommits(newCommits);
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
      if (featureId === 'new' && projectId !== '') {
        const newFeature = await createFeature({
          name: featureName || `${sourceBranch} → ${targetBranch}`,
          color: '#3B82F6',
          source_project_id: projectId,
          source_branch: sourceBranch,
          target_project_id: projectId,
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

  const canProceedStep1 = projectId !== '' && sourceBranch && targetBranch && sourceBranch !== targetBranch;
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
            <div className="form-group">
              <label className="form-label">Project</label>
              <select
                className="form-select"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value ? parseInt(e.target.value, 10) : '')}
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Source Branch</label>
              <select
                className="form-select"
                value={sourceBranch}
                onChange={(e) => setSourceBranch(e.target.value)}
                disabled={branches.length === 0}
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Target Branch</label>
              <select
                className="form-select"
                value={targetBranch}
                onChange={(e) => setTargetBranch(e.target.value)}
                disabled={branches.length === 0}
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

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
                  .filter((f) => f.source_project_id === projectId)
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
                    No new commits found between branches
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

/**
 * Main App component
 */

import React, { useState } from 'react';
import { useSchedulerState } from './hooks/useState';
import { useCommits } from './hooks/useCommits';
import { useFeatures } from './hooks/useFeatures';
import CommitList from './components/CommitList';
import AddCommitsModal from './components/AddCommitsModal';
import SettingsModal from './components/SettingsModal';

function App(): React.ReactElement {
  const { state, loading: stateLoading, pause, resume, run } = useSchedulerState();
  const { commits, loading: commitsLoading, error, refresh, runCommit, skipCommit, retryCommit, deleteCommit, updateCommit, reorderCommit } = useCommits();
  const { features } = useFeatures();

  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const handlePauseResume = async (): Promise<void> => {
    setActionLoading(true);
    try {
      if (state?.running) {
        await pause();
      } else {
        await resume();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleRun = async (): Promise<void> => {
    setActionLoading(true);
    try {
      await run();
      await refresh();
    } finally {
      setActionLoading(false);
    }
  };

  const formatTime = (isoString: string | null): string => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const loading = stateLoading || commitsLoading;

  return (
    <div className="app">
      <header className="header">
        <h1>GSP</h1>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={() => setShowSettingsModal(true)}>
            Settings
          </button>
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            Add Commits
          </button>
        </div>
      </header>

      <main className="main">
        {error && <div className="error">{error}</div>}

        <div className="status-bar">
          <div className="status-item">
            <label>Status:</label>
            <span className={`status-value ${state?.running ? 'status-running' : 'status-paused'}`}>
              {state?.running ? 'Running' : 'Paused'}
            </span>
          </div>
          <div className="status-item">
            <label>Pending:</label>
            <span className="status-value">{state?.pending_count ?? 0}</span>
          </div>
          <div className="status-item">
            <label>Next push:</label>
            <span className="status-value">{formatTime(state?.next_scheduled ?? null)}</span>
          </div>
          <div className="status-item">
            <label>Last run:</label>
            <span className="status-value">{formatTime(state?.last_run ?? null)}</span>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
            <button
              className={`btn ${state?.running ? 'btn-warning' : 'btn-success'}`}
              onClick={handlePauseResume}
              disabled={actionLoading}
            >
              {state?.running ? 'Pause' : 'Resume'}
            </button>
            <button
              className="btn btn-primary"
              onClick={handleRun}
              disabled={actionLoading || !state?.running}
            >
              Run Now
            </button>
            <button className="btn btn-secondary" onClick={refresh}>
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="loading">Loading...</div>
        ) : (
          <CommitList
            commits={commits}
            features={features}
            onRun={runCommit}
            onSkip={skipCommit}
            onRetry={retryCommit}
            onDelete={deleteCommit}
            onUpdate={updateCommit}
            onReorder={reorderCommit}
          />
        )}
      </main>

      {showAddModal && (
        <AddCommitsModal
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false);
            refresh();
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  );
}

export default App;

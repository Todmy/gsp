/**
 * CommitRow component - single commit in the queue
 */

import React, { useState } from 'react';
import type { DraggableProvidedDragHandleProps } from 'react-beautiful-dnd';
import DiffViewer from './DiffViewer';
import type { QueuedCommit, Feature, CommitStatus } from '@core/types';

interface CommitRowProps {
  commit: QueuedCommit;
  feature: Feature | undefined;
  onRun: (id: number) => Promise<void>;
  onSkip: (id: number) => Promise<void>;
  onRetry: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  dragHandleProps?: DraggableProvidedDragHandleProps | null;
}

const STATUS_LABELS: Record<CommitStatus, string> = {
  pending: 'Pending',
  in_progress: 'Running',
  done: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
};

function CommitRow({
  commit,
  feature,
  onRun,
  onSkip,
  onRetry,
  onDelete,
  dragHandleProps,
}: CommitRowProps): React.ReactElement {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);

  const formatDuration = (minutes: number): string => {
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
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

  const truncate = (str: string, maxLen: number): string => {
    if (str.length <= maxLen) return str;
    return str.substring(0, maxLen - 3) + '...';
  };

  const handleAction = async (action: () => Promise<void>): Promise<void> => {
    setLoading(true);
    try {
      await action();
    } finally {
      setLoading(false);
    }
  };

  const canRun = commit.status === 'pending' || commit.status === 'failed';
  const canSkip = commit.status === 'pending' || commit.status === 'failed';
  const canRetry = commit.status === 'failed';
  const canDelete = commit.status !== 'done';

  return (
    <>
      <div
        className="commit-row"
        onClick={() => setExpanded(!expanded)}
        style={{ cursor: 'pointer' }}
      >
        <span
          className="drag-handle"
          {...dragHandleProps}
          onClick={(e) => e.stopPropagation()}
        >
          ⋮⋮
        </span>
        <span>{commit.order_index}</span>
        <span>
          <span className={`status-badge status-${commit.status}`}>
            {STATUS_LABELS[commit.status]}
          </span>
        </span>
        <span>{formatDuration(commit.duration_minutes)}</span>
        <span>{formatTime(commit.scheduled_at)}</span>
        <span>
          {feature && (
            <span
              className="feature-tag"
              style={{ backgroundColor: feature.color + '20', color: feature.color }}
            >
              {truncate(feature.name, 12)}
            </span>
          )}
        </span>
        <span className="commit-message" title={commit.message}>
          <code style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {commit.hash.substring(0, 7)}
          </code>{' '}
          {truncate(commit.message.split('\n')[0] || '', 40)}
        </span>
        <span className="commit-actions" onClick={(e) => e.stopPropagation()}>
          {canRun && (
            <button
              className="btn btn-small btn-success"
              onClick={() => handleAction(() => onRun(commit.id))}
              disabled={loading}
              title="Run now"
            >
              Run
            </button>
          )}
          {canRetry && (
            <button
              className="btn btn-small btn-warning"
              onClick={() => handleAction(() => onRetry(commit.id))}
              disabled={loading}
              title="Retry"
            >
              Retry
            </button>
          )}
          {canSkip && (
            <button
              className="btn btn-small btn-secondary"
              onClick={() => handleAction(() => onSkip(commit.id))}
              disabled={loading}
              title="Skip"
            >
              Skip
            </button>
          )}
          {canDelete && (
            <button
              className="btn btn-small btn-danger"
              onClick={() => handleAction(() => onDelete(commit.id))}
              disabled={loading}
              title="Delete"
            >
              Del
            </button>
          )}
        </span>
      </div>
      {expanded && commit.diff && (
        <div style={{ gridColumn: '1 / -1', padding: '0 1rem 1rem' }}>
          {commit.error_message && (
            <div className="error" style={{ marginBottom: '0.5rem' }}>
              Error: {commit.error_message}
            </div>
          )}
          <DiffViewer diff={commit.diff} />
        </div>
      )}
    </>
  );
}

export default CommitRow;

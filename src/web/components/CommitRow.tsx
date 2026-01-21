/**
 * CommitRow component - single commit in the queue
 */

import React, { useState, useRef, useEffect } from 'react';
import type { DraggableProvidedDragHandleProps } from 'react-beautiful-dnd';
import DiffViewer from './DiffViewer';
import type { QueuedCommit, Feature, CommitStatus } from '@core/types';

interface CommitRowProps {
  commit: QueuedCommit;
  feature: Feature | undefined;
  expanded: boolean;
  onToggleExpand: () => void;
  onRun: (id: number) => Promise<void>;
  onSkip: (id: number) => Promise<void>;
  onRetry: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onUpdate: (id: number, updates: { duration_minutes?: number; scheduled_at?: string }) => Promise<void>;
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
  expanded,
  onToggleExpand,
  onRun,
  onSkip,
  onRetry,
  onDelete,
  onUpdate,
  dragHandleProps,
}: CommitRowProps): React.ReactElement {
  const [loading, setLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editingDuration, setEditingDuration] = useState(false);
  const [editingScheduled, setEditingScheduled] = useState(false);
  const [durationValue, setDurationValue] = useState(commit.duration_minutes);
  const [scheduledValue, setScheduledValue] = useState(commit.scheduled_at || '');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
      second: '2-digit',
    });
  };

  const formatForInput = (isoString: string | null): string => {
    if (!isoString) return '';
    return isoString.slice(0, 19); // YYYY-MM-DDTHH:mm:ss
  };

  const truncate = (str: string, maxLen: number): string => {
    if (str.length <= maxLen) return str;
    return str.substring(0, maxLen - 3) + '...';
  };

  const handleAction = async (action: () => Promise<void>): Promise<void> => {
    setLoading(true);
    setDropdownOpen(false);
    try {
      await action();
    } finally {
      setLoading(false);
    }
  };

  const handleDurationSave = async (): Promise<void> => {
    if (durationValue !== commit.duration_minutes) {
      setLoading(true);
      try {
        await onUpdate(commit.id, { duration_minutes: durationValue });
      } finally {
        setLoading(false);
      }
    }
    setEditingDuration(false);
  };

  const handleScheduledSave = async (): Promise<void> => {
    const newValue = scheduledValue ? new Date(scheduledValue).toISOString() : null;
    if (newValue !== commit.scheduled_at) {
      setLoading(true);
      try {
        await onUpdate(commit.id, { scheduled_at: newValue || undefined });
      } finally {
        setLoading(false);
      }
    }
    setEditingScheduled(false);
  };

  const canEdit = commit.status === 'pending' || commit.status === 'failed';
  const canRun = commit.status === 'pending' || commit.status === 'failed';
  const canSkip = commit.status === 'pending' || commit.status === 'failed';
  const canRetry = commit.status === 'failed';
  const canDelete = commit.status !== 'done';

  return (
    <>
      <div
        className="commit-row"
        onClick={onToggleExpand}
        style={{ cursor: 'pointer' }}
      >
        {/* Drag handle */}
        <span
          className="drag-handle"
          {...dragHandleProps}
          onClick={(e) => e.stopPropagation()}
        >
          ⋮⋮
        </span>

        {/* # (order index) */}
        <span>{commit.order_index}</span>

        {/* Feature */}
        <span>
          {feature ? (
            <span
              className="feature-tag"
              style={{ backgroundColor: feature.color + '20', color: feature.color }}
              title={feature.name}
            >
              {truncate(feature.name, 12)}
            </span>
          ) : (
            <span style={{ color: '#64748b' }}>-</span>
          )}
        </span>

        {/* Status */}
        <span>
          <span className={`status-badge status-${commit.status}`}>
            {STATUS_LABELS[commit.status]}
          </span>
        </span>

        {/* Duration (editable) */}
        <span onClick={(e) => e.stopPropagation()}>
          {editingDuration && canEdit ? (
            <input
              type="number"
              min="1"
              max="480"
              value={durationValue}
              onChange={(e) => setDurationValue(parseInt(e.target.value, 10) || 1)}
              onFocus={(e) => e.target.select()}
              onBlur={handleDurationSave}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleDurationSave();
                if (e.key === 'Escape') {
                  setDurationValue(commit.duration_minutes);
                  setEditingDuration(false);
                }
              }}
              autoFocus
              style={{ width: '4rem', padding: '0.25rem', fontSize: '0.875rem' }}
              className="form-input"
            />
          ) : (
            <span
              onClick={() => canEdit && setEditingDuration(true)}
              style={{ cursor: canEdit ? 'pointer' : 'default' }}
              title={canEdit ? 'Click to edit' : undefined}
            >
              {formatDuration(commit.duration_minutes)}
            </span>
          )}
        </span>

        {/* Scheduled (editable) */}
        <span onClick={(e) => e.stopPropagation()}>
          {editingScheduled && canEdit ? (
            <input
              type="datetime-local"
              step="1"
              value={formatForInput(scheduledValue)}
              onChange={(e) => setScheduledValue(e.target.value)}
              onFocus={(e) => e.target.select()}
              onBlur={handleScheduledSave}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleScheduledSave();
                if (e.key === 'Escape') {
                  setScheduledValue(commit.scheduled_at || '');
                  setEditingScheduled(false);
                }
              }}
              autoFocus
              style={{ width: '12rem', padding: '0.25rem', fontSize: '0.75rem' }}
              className="form-input"
            />
          ) : (
            <span
              onClick={() => canEdit && setEditingScheduled(true)}
              style={{ cursor: canEdit ? 'pointer' : 'default' }}
              title={canEdit ? 'Click to edit' : undefined}
            >
              {formatTime(commit.scheduled_at)}
            </span>
          )}
        </span>

        {/* Message */}
        <span className="commit-message" title={commit.message}>
          <code style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {commit.hash.substring(0, 7)}
          </code>{' '}
          {truncate(commit.message.split('\n')[0] || '', 40)}
        </span>

        {/* Actions dropdown */}
        <span className="commit-actions" onClick={(e) => e.stopPropagation()} ref={dropdownRef}>
          <div style={{ position: 'relative' }}>
            <button
              className="btn btn-small btn-secondary"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              disabled={loading}
            >
              {loading ? '...' : '⋯'}
            </button>
            {dropdownOpen && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '0.25rem',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: '0.375rem',
                  minWidth: '8rem',
                  zIndex: 100,
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.3)',
                }}
              >
                {canRun && (
                  <button
                    className="dropdown-item"
                    onClick={() => handleAction(() => onRun(commit.id))}
                  >
                    ▶ Run now
                  </button>
                )}
                {canRetry && (
                  <button
                    className="dropdown-item"
                    onClick={() => handleAction(() => onRetry(commit.id))}
                  >
                    ↻ Retry
                  </button>
                )}
                {canSkip && (
                  <button
                    className="dropdown-item"
                    onClick={() => handleAction(() => onSkip(commit.id))}
                  >
                    ⏭ Skip
                  </button>
                )}
                {canDelete && (
                  <button
                    className="dropdown-item dropdown-item-danger"
                    onClick={() => handleAction(() => onDelete(commit.id))}
                  >
                    ✕ Delete
                  </button>
                )}
              </div>
            )}
          </div>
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

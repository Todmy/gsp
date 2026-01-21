/**
 * CommitList component - displays the commit queue with drag-drop reordering
 */

import React, { useCallback, useState } from 'react';
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from 'react-beautiful-dnd';
import CommitRow from './CommitRow';
import type { QueuedCommit, Feature } from '@core/types';

interface CommitListProps {
  commits: QueuedCommit[];
  features: Feature[];
  onRun: (id: number) => Promise<void>;
  onSkip: (id: number) => Promise<void>;
  onRetry: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onReorder: (commitId: number, newIndex: number) => Promise<void>;
  onUpdate: (id: number, updates: { duration_minutes?: number; scheduled_at?: string }) => Promise<void>;
}

function CommitList({
  commits,
  features,
  onRun,
  onSkip,
  onRetry,
  onDelete,
  onReorder,
  onUpdate,
}: CommitListProps): React.ReactElement {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const getFeature = (featureId: number): Feature | undefined => {
    return features.find((f) => f.id === featureId);
  };

  const handleToggleExpand = (id: number): void => {
    setExpandedId(expandedId === id ? null : id);
  };

  const handleDragEnd = useCallback(
    (result: DropResult) => {
      if (!result.destination) return;

      const sourceIndex = result.source.index;
      const destinationIndex = result.destination.index;

      if (sourceIndex === destinationIndex) return;

      const commit = commits[sourceIndex];
      if (commit) {
        onReorder(commit.id, destinationIndex);
      }
    },
    [commits, onReorder]
  );

  if (commits.length === 0) {
    return (
      <div className="commit-list">
        <div className="empty-state">
          <h3>No commits in queue</h3>
          <p>Click "Add Commits" to schedule commits for pushing.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="commit-list">
      <div className="commit-list-header">
        <span></span>
        <span>#</span>
        <span>Feature</span>
        <span>Status</span>
        <span>Duration</span>
        <span>Scheduled</span>
        <span>Message</span>
        <span>Actions</span>
      </div>
      <DragDropContext onDragEnd={handleDragEnd}>
        <Droppable droppableId="commits">
          {(provided) => (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              className="commit-list-body"
            >
              {commits.map((commit, index) => (
                <Draggable
                  key={commit.id}
                  draggableId={String(commit.id)}
                  index={index}
                  isDragDisabled={commit.status === 'done' || commit.status === 'in_progress'}
                >
                  {(dragProvided, snapshot) => (
                    <div
                      ref={dragProvided.innerRef}
                      {...dragProvided.draggableProps}
                      className={snapshot.isDragging ? 'dragging' : ''}
                    >
                      <CommitRow
                        commit={commit}
                        feature={getFeature(commit.feature_id)}
                        expanded={expandedId === commit.id}
                        onToggleExpand={() => handleToggleExpand(commit.id)}
                        onRun={onRun}
                        onSkip={onSkip}
                        onRetry={onRetry}
                        onDelete={onDelete}
                        onUpdate={onUpdate}
                        dragHandleProps={dragProvided.dragHandleProps}
                      />
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </div>
  );
}

export default CommitList;

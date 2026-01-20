/**
 * CommitList component - displays the commit queue
 */

import React from 'react';
import CommitRow from './CommitRow';
import type { QueuedCommit, Feature } from '@core/types';

interface CommitListProps {
  commits: QueuedCommit[];
  features: Feature[];
  onRun: (id: number) => Promise<void>;
  onSkip: (id: number) => Promise<void>;
  onRetry: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function CommitList({
  commits,
  features,
  onRun,
  onSkip,
  onRetry,
  onDelete,
}: CommitListProps): React.ReactElement {
  const getFeature = (featureId: number): Feature | undefined => {
    return features.find((f) => f.id === featureId);
  };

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
        <span>#</span>
        <span>Status</span>
        <span>Duration</span>
        <span>Scheduled</span>
        <span>Feature</span>
        <span>Message</span>
        <span>Actions</span>
      </div>
      {commits.map((commit) => (
        <CommitRow
          key={commit.id}
          commit={commit}
          feature={getFeature(commit.feature_id)}
          onRun={onRun}
          onSkip={onSkip}
          onRetry={onRetry}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

export default CommitList;

/**
 * FolderBrowser - Browse filesystem to select a git repository
 */

import React, { useState, useEffect } from 'react';
import { apiGet } from '../hooks/useApi';

interface DirectoryEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isGitRepo: boolean;
}

interface BrowseResponse {
  currentPath: string;
  parentPath: string;
  entries: DirectoryEntry[];
}

interface FolderBrowserProps {
  onSelect: (path: string) => void;
  onCancel: () => void;
}

function FolderBrowser({ onSelect, onCancel }: FolderBrowserProps): React.ReactElement {
  const [currentPath, setCurrentPath] = useState('');
  const [parentPath, setParentPath] = useState('');
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const browse = async (path?: string): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      const query = path ? `?path=${encodeURIComponent(path)}` : '';
      const data = await apiGet<BrowseResponse>(`/filesystem/browse${query}`);
      setCurrentPath(data.currentPath);
      setParentPath(data.parentPath);
      setEntries(data.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to browse');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    browse();
  }, []);

  const handleEntryClick = (entry: DirectoryEntry): void => {
    browse(entry.path);
  };

  const handleGoUp = (): void => {
    if (parentPath && parentPath !== currentPath) {
      browse(parentPath);
    }
  };

  const handleSelectCurrent = (): void => {
    onSelect(currentPath);
  };

  return (
    <div className="folder-browser">
      <div className="folder-browser-header">
        <button
          className="btn btn-small btn-secondary"
          onClick={handleGoUp}
          disabled={!parentPath || parentPath === currentPath}
          title="Go to parent folder"
        >
          ..
        </button>
        <div className="folder-browser-path" title={currentPath}>
          {currentPath}
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="folder-browser-list">
        {loading ? (
          <div className="folder-browser-loading">Loading...</div>
        ) : entries.length === 0 ? (
          <div className="folder-browser-empty">No folders found</div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.path}
              className={`folder-browser-entry ${entry.isGitRepo ? 'is-git-repo' : ''}`}
              onClick={() => handleEntryClick(entry)}
            >
              <span className="folder-icon">{entry.isGitRepo ? '📁' : '📂'}</span>
              <span className="folder-name">{entry.name}</span>
              {entry.isGitRepo && <span className="git-badge">git</span>}
            </div>
          ))
        )}
      </div>

      <div className="form-actions">
        <button className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={handleSelectCurrent}>
          Select
        </button>
      </div>
    </div>
  );
}

export default FolderBrowser;

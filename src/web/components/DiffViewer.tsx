/**
 * DiffViewer component - displays git diff with syntax highlighting
 */

import React from 'react';

interface DiffViewerProps {
  diff: string;
}

function DiffViewer({ diff }: DiffViewerProps): React.ReactElement {
  const lines = diff.split('\n');

  const getLineClass = (line: string): string => {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      return 'diff-line diff-add';
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      return 'diff-line diff-remove';
    }
    if (line.startsWith('@@') || line.startsWith('diff ') || line.startsWith('index ')) {
      return 'diff-line diff-header';
    }
    return 'diff-line';
  };

  return (
    <div className="diff-viewer">
      {lines.map((line, index) => (
        <div key={index} className={getLineClass(line)}>
          {line || ' '}
        </div>
      ))}
    </div>
  );
}

export default DiffViewer;

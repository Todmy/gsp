# Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              User                                       │
└─────────────────────────────────────────────────────────────────────────┘
                    │                           │
                    │ CLI                       │ Browser
                    ▼                           ▼
┌──────────────────────────┐    ┌─────────────────────────────────────────┐
│         CLI              │    │            React Frontend               │
│   src/cli/index.ts       │    │         src/web/App.tsx                 │
│                          │    │                                         │
│  - serve                 │    │  - CommitList (main view)               │
│  - status, list, logs    │    │  - AddCommitsModal                      │
│  - add, pause, resume    │    │  - SettingsModal                        │
│  - config, import        │    │  - DiffViewer                           │
└──────────────────────────┘    └─────────────────────────────────────────┘
            │                                   │
            │                                   │ HTTP (REST)
            ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Express Server                                  │
│                      src/server/index.ts                                │
│                                                                         │
│  Routes:                                                                │
│  ├── /api/commits      - Queue CRUD, run, retry, skip                  │
│  ├── /api/features     - Feature tags                                  │
│  ├── /api/projects     - Repo management                               │
│  ├── /api/config       - Settings                                      │
│  └── /api/state        - Pause/resume/status                           │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          Core Services                                  │
│                                                                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐   │
│  │    db.ts    │  │   git.ts    │  │ scheduler   │  │  patcher    │   │
│  │             │  │             │  │    .ts      │  │    .ts      │   │
│  │ - connect   │  │ - log       │  │             │  │             │   │
│  │ - migrate   │  │ - diff      │  │ - calcNext  │  │ - format    │   │
│  │ - query     │  │ - push      │  │ - isWorkHr  │  │ - apply     │   │
│  │             │  │ - cherryPk  │  │ - skipBreak │  │ - resolve   │   │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                       estimator.ts                               │   │
│  │                                                                  │   │
│  │  - getDiffSize(hash) → lines changed                            │   │
│  │  - estimateDuration(lines, config) → minutes                    │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                            SQLite                                       │
│                          sqlite.db                                      │
│                                                                         │
│  Tables: projects, features, commits, logs, state, config              │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Git Repositories                                │
│                                                                         │
│  Local repos + remotes (GitHub, GitLab, etc.)                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Data Flow

### Adding Commits

```
User selects source/target in UI
            │
            ▼
Frontend calls GET /api/projects/:id/commits?branch=X
            │
            ▼
Backend uses git.ts to get commit log
            │
            ▼
Backend compares with target branch
            │
            ▼
Returns commits not on target
            │
            ▼
User selects commits, sets start time
            │
            ▼
Frontend calls POST /api/commits (batch)
            │
            ▼
Backend calculates scheduled times via scheduler.ts
            │
            ▼
Commits inserted into SQLite
```

### Push Flow

```
Scheduler tick (every minute via cron/launchd)
            │
            ▼
gsp run (or internal timer)
            │
            ▼
Query commits WHERE scheduled_at <= now AND status = 'pending'
            │
            ▼
For each due commit:
    │
    ├── Same repo/branch? → git push
    │
    └── Different? → patcher.ts
            │
            ├── git format-patch
            ├── git am (on target)
            └── git push
            │
            ▼
    Success? → Mark done, log
            │
    Fail? → Retry (3x with backoff)
            │
            └── Still fail? → Mark failed, continue
```

### UI Refresh

```
React app loads
    │
    ▼
useCommits hook fetches GET /api/commits
    │
    ▼
Renders CommitList
    │
    ▼
setInterval(60000) → refetch
    │
    ▼
Manual refresh button → refetch
```

## Component Details

### db.ts

SQLite connection using `better-sqlite3` (synchronous, faster than async for local DB).

```typescript
interface Database {
  connect(): void;
  migrate(): void;

  // Projects
  getProjects(): Project[];
  getProject(id: number): Project;
  createProject(data: CreateProject): Project;

  // Features
  getFeatures(): Feature[];
  createFeature(data: CreateFeature): Feature;

  // Commits
  getCommits(filter?: CommitFilter): Commit[];
  createCommit(data: CreateCommit): Commit;
  updateCommit(id: number, data: UpdateCommit): Commit;

  // Config
  getConfig(key: string): string | null;
  setConfig(key: string, value: string): void;

  // State
  getState(): AppState;
  setState(state: Partial<AppState>): void;

  // Logs
  addLog(commitId: number, action: string, message?: string): void;
  getLogs(limit?: number): Log[];
}
```

### git.ts

Git operations via `simple-git`.

```typescript
interface GitService {
  // Repository info
  getLog(repoPath: string, branch: string, limit?: number): Commit[];
  getDiff(repoPath: string, hash: string): string;
  getDiffStats(repoPath: string, hash: string): { additions: number; deletions: number };

  // Comparisons
  getCommitsNotOnBranch(repoPath: string, sourceBranch: string, targetBranch: string): Commit[];

  // Operations
  push(repoPath: string, branch: string, hash: string): void;
  cherryPick(repoPath: string, hash: string): string; // returns new hash
}
```

### scheduler.ts

Time calculations respecting work schedule.

```typescript
interface Scheduler {
  // Calculate next available push time
  getNextPushTime(startFrom: Date, durationMinutes: number): Date;

  // Check if time is within work hours
  isWorkHour(date: Date): boolean;

  // Skip to next work period
  skipToWorkHour(date: Date): Date;

  // Check if in break
  isBreak(date: Date): boolean;

  // Apply random offset
  applyOffset(date: Date, maxOffset: number): Date;
}
```

### patcher.ts

Cross-repo commit copying.

```typescript
interface Patcher {
  // Generate patch from source commit
  createPatch(sourceRepo: string, hash: string): string;

  // Apply patch to target repo
  applyPatch(targetRepo: string, patchContent: string): string; // returns new hash

  // Full flow: create + apply + cleanup
  copyCommit(
    sourceRepo: string,
    sourceHash: string,
    targetRepo: string,
    targetBranch: string
  ): { success: boolean; newHash?: string; error?: string };
}
```

### estimator.ts

Duration estimation from diff size.

```typescript
interface Estimator {
  // Get lines changed for a commit
  getLinesChanged(repoPath: string, hash: string): number;

  // Estimate duration based on config
  estimateDuration(linesChanged: number, config: EstimatorConfig): number;
}

interface EstimatorConfig {
  base: number;        // Minimum minutes (default: 15)
  perLines: number;    // Minutes per 10 lines (default: 1)
  max: number;         // Maximum minutes (default: 240)
  offset: number;      // Random offset ± minutes (default: 3)
}
```

## Error Handling

### Retry Strategy

```
Attempt 1 → Fail → Wait 30s
Attempt 2 → Fail → Wait 60s
Attempt 3 → Fail → Wait 120s
Attempt 4 → Fail → Mark failed, continue queue
```

### Error Types

| Error | Handling |
|-------|----------|
| Network error | Retry with backoff |
| Auth error | Mark failed, notify |
| Merge conflict | Mark failed, show diff |
| Repo not found | Mark failed, log |
| Invalid state | Skip, log warning |

## Security Considerations

- SQLite DB is local only, no network exposure
- Git credentials use system keychain/SSH
- Web UI binds to localhost by default
- No sensitive data in logs (hashes only, not diffs with secrets)

## Performance

- SQLite handles thousands of commits easily
- Diff caching for frequently viewed commits
- Frontend pagination for large queues
- Polling interval configurable (default: 60s)

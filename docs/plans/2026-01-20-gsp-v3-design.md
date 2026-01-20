# GSP v3 — Git Scheduled Push Redesign

Complete rewrite of gsp (Git Scheduled Push) with web UI and enhanced features.

## Overview

**Goal:** Replace bash gsp script with Node.js application featuring:
- Web UI for visual queue management
- Cross-repo commit scheduling (GitHub ↔ GitLab)
- Multi-feature interleaving with order validation
- Smart duration estimation from diff size

**Stack:**
- Backend: Node.js + Express + TypeScript
- Frontend: React + Vite
- Database: SQLite
- CLI: Commander.js

## Data Model

```sql
-- Projects (repos)
CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  remote_url TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Features (grouping for commits)
CREATE TABLE features (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  source_project_id INTEGER REFERENCES projects(id),
  source_branch TEXT NOT NULL,
  target_project_id INTEGER REFERENCES projects(id),
  target_branch TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Commits queue
CREATE TABLE commits (
  id INTEGER PRIMARY KEY,
  feature_id INTEGER REFERENCES features(id),
  hash TEXT NOT NULL,
  target_hash TEXT,
  message TEXT NOT NULL,
  diff TEXT,
  lines_changed INTEGER,
  duration_minutes INTEGER,
  scheduled_at TIMESTAMP,
  status TEXT DEFAULT 'pending',
  retries INTEGER DEFAULT 0,
  error_message TEXT,
  pushed_at TIMESTAMP,
  order_index INTEGER,
  parent_commit_id INTEGER REFERENCES commits(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Operation logs
CREATE TABLE logs (
  id INTEGER PRIMARY KEY,
  commit_id INTEGER REFERENCES commits(id),
  action TEXT NOT NULL,
  message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- App state
CREATE TABLE state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Work schedule config
CREATE TABLE config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

## Core Features

### 1. Cross-Repo Commits

Source and target can differ:
- Same project, different branch → cherry-pick
- Different projects → patch-based (`git format-patch` + `git am`)

Handles GitHub ↔ GitLab scenarios.

### 2. Multi-Feature Interleaving

Multiple features can be scheduled together:
```
commit 1 feature A
commit 2 feature A
commit 1 feature B  ← interleaved
commit 3 feature A
commit 1 feature C  ← interleaved
```

Order validation: commits within a feature must maintain git order. `parent_commit_id` enforces this — can't push if parent not done.

### 3. Smart Duration Estimation

Formula:
- Base: 15 min minimum
- +1 min per 10 lines changed
- Cap: 240 min (4 hours)
- Random offset: ±3 min (natural-looking times)

Configurable in settings.

### 4. Error Handling

Retry flow:
1. Push attempt fails
2. Retry up to 3 times with backoff (30s, 60s, 120s)
3. If still failing, mark as failed, continue to next
4. Manual actions: Retry, Skip, Run Immediately

## UI Design

### Main View — Commit List

- List of commits with: feature tag (colored), duration, scheduled time, size (+/-lines)
- Click row → expand accordion with scrollable diff
- Drag handle for reorder (validates order constraints)
- Inline edit for duration and time
- Actions: Run, Skip, Edit
- Auto-refresh every 60 seconds + manual refresh button

### Add Commits Modal

1. Select or create feature (auto-suggests from branch name)
2. Pick source project + branch
3. Pick target project + branch
4. UI compares, shows commits not on target
5. Duration auto-estimated, adjustable
6. Select commits (checkbox disabled if parent not selected)
7. Pick start time

### Settings

- Work hours: start, end, days
- Breaks: list with add/remove
- Duration estimation: base, per-line, max, random offset
- Week preview showing work blocks

## CLI Interface

```bash
# Web UI
gsp serve [--port 3847]

# Status
gsp status
gsp list
gsp logs [n]

# Queue management
gsp pause
gsp resume
gsp run

# Add commits
gsp add                           # interactive
gsp add --project X --source Y --target Z --all --start "datetime"

# Import from old gsp
gsp import ~/.gsp/queue.json

# Config
gsp config
gsp config set <key> <value>
```

## Project Structure

```
gsp/
├── package.json
├── tsconfig.json
├── sqlite.db
│
├── src/
│   ├── cli/
│   │   ├── index.ts
│   │   └── commands/
│   │
│   ├── server/
│   │   ├── index.ts
│   │   └── routes/
│   │
│   ├── core/
│   │   ├── db.ts
│   │   ├── git.ts
│   │   ├── scheduler.ts
│   │   ├── patcher.ts
│   │   └── estimator.ts
│   │
│   └── web/
│       ├── App.tsx
│       └── components/
│
└── scripts/
    └── migrate.ts
```

## Dependencies

- `better-sqlite3` — SQLite
- `express` — API server
- `simple-git` — git operations
- `commander` — CLI parsing
- `react`, `vite` — frontend
- `react-beautiful-dnd` — drag-drop reorder

## Migration Path

1. Run `gsp import ~/.gsp/queue.json` to import existing queue
2. New gsp takes over scheduling
3. Old bash script can be removed

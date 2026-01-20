# GSP v3 Implementation Plan

## Overview

This plan breaks the GSP v3 implementation into parallelizable work streams for multiple agents. Tasks are organized by dependencies — parallel work is possible where outputs don't overlap.

## Gantt Chart

```mermaid
gantt
    title GSP v3 Implementation Plan
    dateFormat  YYYY-MM-DD

    section Phase 1: Foundation
    Project setup (package.json, tsconfig)     :p1-setup, 2026-01-21, 1d
    Core types (src/core/types.ts)             :p1-types, after p1-setup, 1d
    Database schema (src/core/db.ts)           :p1-db, after p1-types, 1d

    section Phase 2: Core Services (Parallel)
    Git operations (git.ts)                    :p2-git, after p1-db, 2d
    Scheduler logic (scheduler.ts)             :p2-sched, after p1-db, 2d
    Duration estimator (estimator.ts)          :p2-est, after p1-db, 1d
    Error handling (errors.ts)                 :p2-err, after p1-db, 1d

    section Phase 3: API Layer (Parallel)
    Server setup + middleware                  :p3-server, after p2-git, 1d
    State routes (pause/resume/run)            :p3-state, after p3-server, 1d
    Projects routes                            :p3-proj, after p3-server, 1d
    Features routes                            :p3-feat, after p3-server, 1d
    Commits routes                             :p3-commits, after p3-server p2-sched, 2d
    Config routes                              :p3-config, after p3-server, 1d
    Logs routes                                :p3-logs, after p3-server, 1d

    section Phase 4: CLI (Parallel with Phase 3)
    CLI framework setup                        :p4-cli, after p1-db, 1d
    serve command                              :p4-serve, after p4-cli p3-server, 1d
    status command                             :p4-status, after p4-cli p3-state, 1d
    list command                               :p4-list, after p4-cli p3-commits, 1d
    add command (interactive)                  :p4-add, after p4-cli p3-commits p3-feat, 2d
    pause/resume/run commands                  :p4-ctrl, after p4-cli p3-state, 1d
    config command                             :p4-config, after p4-cli p3-config, 1d

    section Phase 5: Frontend - Setup
    Vite + React setup                         :p5-setup, after p3-server, 1d
    API client hooks base                      :p5-hooks, after p5-setup, 1d

    section Phase 5: Frontend - Components (Parallel)
    CommitList component                       :p5-list, after p5-hooks, 2d
    CommitRow component                        :p5-row, after p5-hooks, 1d
    AddCommitsModal                            :p5-add, after p5-hooks p3-feat, 2d
    SettingsModal                              :p5-settings, after p5-hooks p3-config, 1d
    WeekPreview component                      :p5-preview, after p5-hooks, 1d
    App shell + routing                        :p5-app, after p5-list p5-row, 1d

    section Phase 6: P1 Features
    Multi-feature interleaving                 :p6-multi, after p5-app, 2d
    Order validation (API + UI)                :p6-order, after p6-multi, 2d
    DiffViewer component                       :p6-diff, after p5-app, 2d
    Drag-drop reorder                          :p6-dnd, after p6-order, 2d

    section Phase 7: P2 Features
    Patcher service (cross-repo)               :p7-patch, after p6-order, 2d
    Import command (old gsp)                   :p7-import, after p4-add, 1d

    section Phase 8: Polish
    Testing & bug fixes                        :p8-test, after p6-dnd p7-patch, 2d
    Documentation updates                      :p8-docs, after p8-test, 1d
```

## Work Streams by Agent

### Parallel Execution Windows

```
Timeline (days)    1    2    3    4    5    6    7    8    9   10   11   12   13   14   15
                   |----|----|----|----|----|----|----|----|----|----|----|----|----|----|

Agent A (Backend)  [setup][types][db  ][git------][server][commits----][order----][patch---]
Agent B (Backend)  [    ][     ][    ][scheduler-][state ][features   ][multi----][       ]
Agent C (Backend)  [    ][     ][    ][estimator ][config][logs       ][         ][       ]
Agent D (CLI)      [    ][     ][    ][cli-setup ][serve ][add--------][         ][import ]
Agent E (Frontend) [    ][     ][    ][          ][vite  ][hooks][row ][list-----][diff---]
Agent F (Frontend) [    ][     ][    ][          ][      ][     ][add-][settings ][dnd----]
```

## Phase Details

---

### Phase 1: Foundation (Sequential)

**Must complete before parallel work begins.**

| Task | File | Description | Dependencies |
|------|------|-------------|--------------|
| 1.1 Project setup | `package.json`, `tsconfig.json`, `vite.config.ts` | Initialize project with all dependencies | None |
| 1.2 Core types | `src/core/types.ts` | Define all shared interfaces: `Project`, `Feature`, `Commit`, `Config`, `State` | 1.1 |
| 1.3 Database | `src/core/db.ts` | SQLite connection, schema creation, migration logic | 1.2 |

**Deliverables:**
- Working `npm install && npm run typecheck`
- Database initializes with all tables
- Types exported for use by other modules

---

### Phase 2: Core Services (4 Agents Parallel)

| Task | Agent | File | Description | Dependencies |
|------|-------|------|-------------|--------------|
| 2.1 Git operations | A | `src/core/git.ts` | `getCommitLog`, `getDiff`, `push`, `cherryPick` | 1.3 |
| 2.2 Scheduler | B | `src/core/scheduler.ts` | `calculateNextPushTime`, work hours logic, break handling | 1.3 |
| 2.3 Estimator | C | `src/core/estimator.ts` | `estimateDuration` from lines changed | 1.3 |
| 2.4 Errors | C | `src/core/errors.ts` | Custom error classes: `GitError`, `SchedulerError` | 1.3 |

**Interfaces (define in types.ts first):**

```typescript
// git.ts
interface GitService {
  getCommitLog(repoPath: string, count: number): Promise<CommitInfo[]>;
  getDiff(repoPath: string, hash: string): Promise<string>;
  push(repoPath: string, branch: string): Promise<PushResult>;
  cherryPick(repoPath: string, hash: string): Promise<CherryPickResult>;
}

// scheduler.ts
interface SchedulerService {
  calculateNextPushTime(start: Date, durationMinutes: number, config: WorkConfig): Date;
  isWorkTime(date: Date, config: WorkConfig): boolean;
}

// estimator.ts
interface EstimatorService {
  estimateDuration(linesChanged: number, config: EstimatorConfig): number;
}
```

**Deliverables:**
- Each service has unit tests
- Services are stateless, easy to mock

---

### Phase 3: API Layer (5 Agents Parallel)

**Depends on:** Phase 2 (at least git and scheduler)

| Task | Agent | File | Description | Endpoints |
|------|-------|------|-------------|-----------|
| 3.0 Server setup | A | `src/server/index.ts` | Express app, middleware, error handling | - |
| 3.1 State routes | A | `src/server/routes/state.ts` | Pause/resume/run scheduler | `GET/POST /state` |
| 3.2 Projects routes | B | `src/server/routes/projects.ts` | CRUD projects, list branches | `/projects/*` |
| 3.3 Features routes | B | `src/server/routes/features.ts` | CRUD features | `/features/*` |
| 3.4 Commits routes | A | `src/server/routes/commits.ts` | Queue operations, reorder | `/commits/*` |
| 3.5 Config routes | C | `src/server/routes/config.ts` | Get/set work schedule | `/config` |
| 3.6 Logs routes | C | `src/server/routes/logs.ts` | Operation history | `/logs` |

**API Contract (see docs/api.md for full spec):**

```
GET  /state              → { running: boolean, pending: number, ... }
POST /state/pause        → { running: false }
POST /state/resume       → { running: true }
POST /state/run          → { processed: number }

GET  /projects           → Project[]
POST /projects           → Project
GET  /projects/:id       → Project
GET  /projects/:id/branches → string[]
GET  /projects/:id/commits  → CommitInfo[]

GET  /features           → Feature[]
POST /features           → Feature
PATCH /features/:id      → Feature
DELETE /features/:id     → void

GET  /commits            → QueuedCommit[]
POST /commits            → QueuedCommit[]
PATCH /commits/:id       → QueuedCommit
DELETE /commits/:id      → void
POST /commits/:id/run    → QueuedCommit
POST /commits/:id/skip   → QueuedCommit
POST /commits/:id/retry  → QueuedCommit
POST /commits/reorder    → QueuedCommit[]

GET  /config             → Config
PATCH /config            → Config

GET  /logs               → LogEntry[]
```

**Deliverables:**
- All endpoints return JSON
- Consistent error format
- Integration tests for each route

---

### Phase 4: CLI (Parallel with Phase 3)

**Depends on:** Phase 1 (db) and Phase 3 (routes as they complete)

| Task | Agent | File | Description | Depends On |
|------|-------|------|-------------|------------|
| 4.0 CLI setup | D | `src/cli/index.ts` | Commander.js setup, command registration | 1.3 |
| 4.1 serve | D | `src/cli/commands/serve.ts` | Start web server | 3.0 |
| 4.2 status | D | `src/cli/commands/status.ts` | Show queue status | 3.1 |
| 4.3 list | D | `src/cli/commands/list.ts` | List queued commits | 3.4 |
| 4.4 add | D | `src/cli/commands/add.ts` | Add commits (interactive + flags) | 3.3, 3.4 |
| 4.5 pause/resume/run | D | `src/cli/commands/pause.ts`, etc. | Control scheduler | 3.1 |
| 4.6 config | D | `src/cli/commands/config.ts` | Get/set configuration | 3.5 |

**Deliverables:**
- `gsp --help` shows all commands
- Each command works standalone

---

### Phase 5: Frontend (2 Agents Parallel)

**Depends on:** Phase 3 (API endpoints)

#### Setup (Sequential)

| Task | File | Description |
|------|------|-------------|
| 5.0 Vite setup | `vite.config.ts`, `src/web/index.html` | React + Vite config, proxy to API |
| 5.1 Hooks base | `src/web/hooks/useApi.ts` | Base fetch hook with error handling |

#### Components (Parallel)

| Task | Agent | File | Description | Depends On |
|------|-------|------|-------------|------------|
| 5.2 useCommits | E | `src/web/hooks/useCommits.ts` | Fetch/mutate commits queue | 5.1 |
| 5.3 useProjects | E | `src/web/hooks/useProjects.ts` | Fetch projects list | 5.1 |
| 5.4 useConfig | F | `src/web/hooks/useConfig.ts` | Fetch/update config | 5.1 |
| 5.5 CommitRow | E | `src/web/components/CommitRow.tsx` | Single commit display | 5.2 |
| 5.6 CommitList | E | `src/web/components/CommitList.tsx` | Main queue view | 5.5 |
| 5.7 AddCommitsModal | F | `src/web/components/AddCommitsModal.tsx` | Add commits workflow | 5.2, 5.3 |
| 5.8 SettingsModal | F | `src/web/components/SettingsModal.tsx` | Work schedule config | 5.4 |
| 5.9 WeekPreview | F | `src/web/components/WeekPreview.tsx` | Visual schedule | 5.4 |
| 5.10 App shell | E | `src/web/App.tsx` | Main app, layout, state | 5.6, 5.7, 5.8 |

**Deliverables:**
- UI displays commit queue
- Add commits workflow works
- Settings can be modified
- Auto-refresh every 60s

---

### Phase 6: P1 Features

**Depends on:** Phase 5 complete

| Task | File(s) | Description |
|------|---------|-------------|
| 6.1 Multi-feature | `commits.ts`, `CommitRow.tsx` | Color-coded feature tags, filtering |
| 6.2 Order validation | `src/core/validator.ts`, `commits.ts` | Prevent invalid reordering |
| 6.3 DiffViewer | `src/web/components/DiffViewer.tsx` | Scrollable diff in accordion |
| 6.4 Drag-drop | `CommitList.tsx` | react-beautiful-dnd integration |

---

### Phase 7: P2 Features

| Task | File(s) | Description |
|------|---------|-------------|
| 7.1 Patcher | `src/core/patcher.ts` | Cross-repo patch operations |
| 7.2 Import | `src/cli/commands/import.ts` | Import from old gsp JSON |

---

### Phase 8: Polish

| Task | Description |
|------|-------------|
| 8.1 Testing | Fill test coverage gaps, fix bugs |
| 8.2 Docs | Update API docs, add usage examples |

---

## Task Dependencies Graph

```
                    ┌─────────────────────────────────────────────────────────────┐
                    │                                                             │
                    ▼                                                             │
┌─────────┐    ┌─────────┐    ┌─────────────────────────────────────────┐         │
│  Setup  │───▶│  Types  │───▶│                Database                 │         │
└─────────┘    └─────────┘    └─────────────────────────────────────────┘         │
                                   │         │         │         │                │
                    ┌──────────────┼─────────┼─────────┼─────────┘                │
                    │              │         │         │                          │
                    ▼              ▼         ▼         ▼                          │
               ┌─────────┐   ┌─────────┐ ┌─────────┐ ┌─────────┐                  │
               │   Git   │   │Scheduler│ │Estimator│ │  Errors │                  │
               └─────────┘   └─────────┘ └─────────┘ └─────────┘                  │
                    │              │         │                                    │
                    └──────┬───────┴─────────┘                                    │
                           │                                                      │
                           ▼                                                      │
                    ┌─────────────┐                                               │
                    │   Server    │◀──────────────────────────────────────────────┘
                    └─────────────┘                     CLI Setup
                           │
         ┌─────────┬───────┼───────┬─────────┬─────────┐
         │         │       │       │         │         │
         ▼         ▼       ▼       ▼         ▼         ▼
    ┌─────────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────────┐ ┌─────┐
    │  State  │ │Proj │ │Feat │ │Comm │ │ Config  │ │Logs │
    └─────────┘ └─────┘ └─────┘ └─────┘ └─────────┘ └─────┘
         │         │       │       │         │
         │         └───┬───┘       │         │
         │             │           │         │
         ▼             ▼           ▼         ▼
    ┌─────────────────────────────────────────────┐
    │              CLI Commands                    │
    │  serve, status, list, add, pause, config    │
    └─────────────────────────────────────────────┘
                           │
                           ▼
    ┌─────────────────────────────────────────────┐
    │              Frontend Setup                  │
    │           Vite + Hooks Base                  │
    └─────────────────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         ▼                 ▼                 ▼
    ┌─────────┐      ┌──────────┐     ┌──────────┐
    │CommitRow│      │AddModal  │     │Settings  │
    └─────────┘      └──────────┘     └──────────┘
         │                 │                 │
         ▼                 │                 │
    ┌─────────┐            │                 │
    │CommitLst│            │                 │
    └─────────┘            │                 │
         │                 │                 │
         └────────┬────────┴─────────────────┘
                  │
                  ▼
           ┌─────────────┐
           │   App.tsx   │
           └─────────────┘
                  │
    ┌─────────────┼─────────────┐
    │             │             │
    ▼             ▼             ▼
┌───────┐   ┌───────────┐  ┌─────────┐
│ Multi │   │Order Valid│  │DiffView │
│Feature│   └───────────┘  └─────────┘
└───────┘         │
                  ▼
           ┌─────────────┐
           │  Drag-Drop  │
           └─────────────┘
                  │
    ┌─────────────┴─────────────┐
    │                           │
    ▼                           ▼
┌─────────┐               ┌─────────┐
│ Patcher │               │ Import  │
└─────────┘               └─────────┘
```

## Estimated Timeline

| Phase | Duration | Agents | Parallel Factor |
|-------|----------|--------|-----------------|
| Phase 1: Foundation | 3 days | 1 | 1x (sequential) |
| Phase 2: Core Services | 2 days | 4 | 4x |
| Phase 3: API Layer | 2 days | 3 | 3x |
| Phase 4: CLI | 3 days | 1 | (parallel with Phase 3) |
| Phase 5: Frontend | 3 days | 2 | 2x |
| Phase 6: P1 Features | 4 days | 2 | 2x |
| Phase 7: P2 Features | 2 days | 2 | 2x |
| Phase 8: Polish | 2 days | 2 | 2x |

**Total with max parallelization: ~12-15 days**
**Total sequential: ~21 days**

## Agent Assignment Recommendations

| Agent | Specialization | Phases |
|-------|----------------|--------|
| Agent A | Backend core | 1, 2 (git), 3 (server, state, commits) |
| Agent B | Backend features | 2 (scheduler), 3 (projects, features) |
| Agent C | Backend support | 2 (estimator, errors), 3 (config, logs) |
| Agent D | CLI | 4 (all commands) |
| Agent E | Frontend core | 5 (hooks, CommitList, CommitRow, App) |
| Agent F | Frontend features | 5 (modals), 6 (diff, drag-drop) |

## Verification Checkpoints

After each phase, run:

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

**Phase-specific checks:**

| Phase | Verification |
|-------|--------------|
| Phase 1 | Database initializes, types compile |
| Phase 2 | Core service unit tests pass |
| Phase 3 | API integration tests pass, `curl` endpoints work |
| Phase 4 | CLI commands work: `gsp status`, `gsp list` |
| Phase 5 | UI loads, displays commits, add modal works |
| Phase 6 | Drag-drop works, order validation prevents invalid moves |
| Phase 7 | Cross-repo commit copies successfully |
| Phase 8 | All tests pass, no console errors in UI |

# Claude Code Instructions

## Project Overview

GSP (Git Scheduled Push) is a Node.js application for scheduling git commits. It has:
- Express backend API
- React frontend (Vite)
- SQLite database
- CLI interface

## Tech Stack

- **Runtime:** Node.js 20+
- **Language:** TypeScript (strict mode)
- **Backend:** Express.js
- **Frontend:** React 18 + Vite
- **Database:** SQLite via better-sqlite3
- **CLI:** Commander.js
- **Git operations:** simple-git
- **Testing:** Vitest

## Project Structure

```
src/
├── cli/                 # CLI entry point and commands
│   ├── index.ts         # Main CLI entry, command registration
│   └── commands/        # Individual command handlers
│       ├── serve.ts     # Start web server
│       ├── status.ts    # Show queue status
│       ├── list.ts      # List commits
│       ├── add.ts       # Add commits (interactive + flags)
│       ├── pause.ts     # Pause scheduler
│       ├── resume.ts    # Resume scheduler
│       ├── run.ts       # Process due commits
│       ├── config.ts    # Get/set configuration
│       └── import.ts    # Import from old gsp JSON
│
├── server/              # Express API
│   ├── index.ts         # Server setup, middleware
│   └── routes/
│       ├── commits.ts   # CRUD for commits queue
│       ├── features.ts  # Feature tag management
│       ├── projects.ts  # Project/repo management
│       ├── config.ts    # Configuration endpoints
│       └── state.ts     # Pause/resume/status
│
├── core/                # Shared business logic
│   ├── db.ts            # SQLite connection and migrations
│   ├── git.ts           # Git operations (log, diff, push)
│   ├── scheduler.ts     # Time calculations, work hours
│   ├── patcher.ts       # Cross-repo patch operations
│   └── estimator.ts     # Duration estimation from diff
│
└── web/                 # React frontend
    ├── index.html
    ├── main.tsx         # React entry
    ├── App.tsx          # Main app component
    ├── components/
    │   ├── CommitList.tsx       # Main commit queue view
    │   ├── CommitRow.tsx        # Single commit with actions
    │   ├── DiffViewer.tsx       # Scrollable diff display
    │   ├── AddCommitsModal.tsx  # Add commits workflow
    │   ├── SettingsModal.tsx    # Work schedule config
    │   └── WeekPreview.tsx      # Visual schedule preview
    └── hooks/
        ├── useCommits.ts        # Fetch/mutate commits
        ├── useProjects.ts       # Project list
        └── useConfig.ts         # Configuration state
```

## Database Schema

Located in `src/core/db.ts`. Tables:
- `projects` — Git repositories
- `features` — Commit groupings with source/target
- `commits` — The queue, with status/scheduling
- `logs` — Operation history
- `state` — App state (running/paused)
- `config` — Key-value settings

See `docs/plans/2026-01-20-gsp-v3-design.md` for full schema.

## Key Concepts

### Order Validation

Commits within a feature must maintain git order. The `parent_commit_id` field enforces this:
- Can't push commit if parent not done
- Can't reorder commit before its ancestor
- UI disables invalid drag-drop operations

### Cross-Repo Commits

When source and target differ:
1. Generate patch: `git format-patch -1 <hash>`
2. Apply to target: `git am <patch>`
3. Push new commit

Handle conflicts gracefully — mark failed, log error, continue.

### Duration Estimation

Formula in `src/core/estimator.ts`:
```
duration = max(base, min(base + (lines / 10), max_duration)) ± random_offset
```

### Work Schedule

Scheduler in `src/core/scheduler.ts` calculates next push time:
1. Start from current time (or specified start)
2. Skip non-work hours
3. Skip breaks
4. Skip weekends
5. Add duration
6. Apply random offset

## Coding Standards

### TypeScript

- Strict mode enabled
- Explicit return types on functions
- No `any` unless absolutely necessary
- Prefer `interface` over `type` for objects

### Error Handling

- Use custom error classes in `src/core/errors.ts`
- Always catch and log errors
- Return appropriate HTTP status codes
- Never swallow errors silently

### Git Operations

- All git ops go through `src/core/git.ts`
- Use `simple-git` library
- Handle errors (repo not found, conflicts, network)
- Log all operations

### API Design

- RESTful endpoints
- JSON request/response
- Consistent error format: `{ error: string, details?: any }`
- Use HTTP status codes correctly

### Frontend

- Functional components with hooks
- Keep components small and focused
- Colocate styles (CSS modules or Tailwind)
- Auto-refresh via polling, not WebSocket

## Commands Reference

```bash
# Development
npm run dev          # Start dev server with hot reload
npm run build        # Production build
npm test             # Run tests
npm run lint         # ESLint check
npm run typecheck    # TypeScript check

# CLI (after npm link)
gsp serve            # Start web UI
gsp status           # Queue status
gsp list             # List commits
gsp add              # Add commits
gsp pause            # Pause scheduler
gsp resume           # Resume scheduler
gsp run              # Process due commits
gsp config           # Show/set config
```

## Testing

- Unit tests for core logic (scheduler, estimator, patcher)
- Integration tests for API endpoints
- Use fixtures for git operations (mock repos)
- Test file naming: `*.test.ts`

## Common Tasks

### Adding a new CLI command

1. Create `src/cli/commands/<name>.ts`
2. Export command handler function
3. Register in `src/cli/index.ts`

### Adding a new API endpoint

1. Create or modify route in `src/server/routes/`
2. Add to router in `src/server/index.ts`
3. Document in `docs/api.md`

### Adding a new React component

1. Create in `src/web/components/`
2. Keep under 200 lines
3. Extract hooks if logic is reusable

### Modifying database schema

1. Update schema in `src/core/db.ts`
2. Add migration logic
3. Update design doc if significant change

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

## Verification Workflow

**Run these commands in order before considering any change complete:**

```bash
# 1. Type checking — catches type errors early
npm run typecheck
# Expected: No output (clean exit)
# If fails: Fix type errors shown in output

# 2. Linting — enforces code style
npm run lint
# Expected: No output (clean exit)
# If fails: Run `npm run lint -- --fix` for auto-fixable issues

# 3. Tests — verifies functionality
npm test
# Expected: All tests pass with green output
# If fails: Check test output for assertion failures

# 4. Build — ensures production bundle works
npm run build
# Expected: "Build completed" or similar success message
# If fails: Usually a TypeScript or import error missed by typecheck
```

### Quick Verification (during development)

```bash
# Fast feedback loop — run after each significant change
npm run typecheck && npm run lint
```

### Full Verification (before commit)

```bash
# Complete check — must pass before any commit
npm run typecheck && npm run lint && npm test && npm run build
```

### Common Failures and Fixes

| Error | Likely Cause | Fix |
|-------|--------------|-----|
| `Cannot find module 'X'` | Missing import or dependency | Check import path, run `npm install` |
| `Type 'X' is not assignable to 'Y'` | Interface mismatch | Check function signatures, update types |
| `Property 'X' does not exist` | Typo or missing field | Verify property name against interface |
| `Unexpected token` | Syntax error | Check for missing brackets, semicolons |
| Test assertion failed | Logic error or outdated test | Verify expected behavior, update test if spec changed |
| `ENOENT: no such file` | Missing file reference | Check file paths, ensure file exists |
| `SQLITE_ERROR` | Schema mismatch | Delete `data/gsp.db` and restart (dev only) |

### When to Run What

| Change Type | Required Checks |
|-------------|-----------------|
| TypeScript code | typecheck → lint → test → build |
| Test files only | test |
| Config files (tsconfig, vite, etc.) | typecheck → build |
| SQL schema | test (integration tests verify schema) |
| Documentation only | None (but verify links work) |
| Package.json dependencies | `npm install` → full verification |

### Verification for Specific Areas

**Core logic (`src/core/*`):**
```bash
npm test -- --grep "core"  # Run core-specific tests
```

**API endpoints (`src/server/*`):**
```bash
npm test -- --grep "api"   # Run API integration tests
```

**Frontend (`src/web/*`):**
```bash
npm run build              # Vite build catches most issues
```

### Signs of Complete Work

A change is ready for commit when:
- [ ] All 4 verification commands pass
- [ ] No `// TODO` comments left unaddressed
- [ ] No `console.log` debugging statements remain
- [ ] New code follows patterns in existing codebase
- [ ] If API changed: `docs/api.md` updated
- [ ] If schema changed: migration logic added

## Test Patterns

### When to Write Tests

Write tests when logic is **non-trivial**:
- Business logic with conditions/calculations (scheduler, estimator)
- Data transformations (patcher, git operations)
- Edge cases that could break silently

Skip tests for:
- Simple CRUD with no logic
- Direct pass-through functions
- UI components (unless complex state logic)

### Mocking Strategy

Use **mixed approach** — pick what fits:

```typescript
// Unit tests: mock at module level for isolation
vi.mock('../core/git', () => ({
  getCommitLog: vi.fn().mockResolvedValue([...]),
}));

// Integration tests: use real fixtures
// Create temp git repo in beforeEach, clean up in afterEach
const testRepo = await createTestRepo();
```

### Test File Structure

```typescript
// src/core/scheduler.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { calculateNextPushTime } from './scheduler';

describe('scheduler', () => {
  describe('calculateNextPushTime', () => {
    it('skips weekends', () => {
      const friday5pm = new Date('2026-01-23T17:00:00');
      const result = calculateNextPushTime(friday5pm, 60);

      expect(result.getDay()).toBe(1); // Monday
    });

    it('respects work hours', () => {
      // ...
    });
  });
});
```

### Test Fixtures Location

```
src/
├── core/
│   ├── scheduler.ts
│   ├── scheduler.test.ts      # Unit test next to source
│   └── __fixtures__/          # Shared fixtures for core
│       └── sample-commits.ts
└── server/
    └── routes/
        ├── commits.ts
        └── commits.test.ts    # Integration test
```

## Decision Framework

**Core principle: Be pragmatic.** Choose the simplest solution that works. Less code = less cost = fewer bugs. When in doubt, pick the approach that:
- Requires less code to write
- Requires less code to maintain
- Gets the job done without over-engineering

### When to Create New File vs Extend Existing

Consider **all factors**, prefer minimal files when related:

| Factor | New File | Extend Existing |
|--------|----------|-----------------|
| **Lines** | Existing file > 200 lines | File has room |
| **Functions** | Would add 5+ unrelated functions | Adding 1-2 related functions |
| **Domain** | Different domain/responsibility | Same domain |
| **Imports** | Would need completely different imports | Shares most imports |

**Pragmatic default:** If you're adding a function and asking "does this belong here?", it probably does. Only split when the answer is clearly "no". Creating fewer files is almost always better.

### When to Create Custom Error Class

**Pragmatic default:** Use standard `Error` with good message. Only create custom class when you actually need to catch it specifically.

```typescript
// Usually sufficient:
throw new Error(`Failed to apply commit ${hash}: ${reason}`);

// Create custom error ONLY when:
// - You catch and handle this error type differently
// - Error must carry structured data for handling

// src/core/errors.ts
export class GitConflictError extends Error {
  constructor(public commitHash: string, public conflictFiles: string[]) {
    super(`Conflict applying ${commitHash}`);
  }
}
```

### When to Extract a Hook

**Pragmatic default:** Keep logic inline until you actually need to reuse it.

```typescript
// Extract hook ONLY when:
// - Logic is reused across 2+ components (actual reuse, not hypothetical)
// - Component is genuinely hard to understand

// Keep inline when:
// - Single useState/useEffect
// - Used in one component only
// - "Might need it elsewhere someday" — don't pre-optimize
```

### Type Definitions Location

Use **per-module types.ts**:

```
src/
├── core/
│   ├── types.ts       # Commit, Feature, Project interfaces
│   ├── db.ts          # imports from ./types
│   └── scheduler.ts   # imports from ./types
├── server/
│   └── types.ts       # Request/Response types, API DTOs
└── web/
    └── types.ts       # Component props, UI state types
```

**Rule:** If a type is used across modules, put it in the module that "owns" the concept. `Commit` type lives in `core/types.ts` even if server and web import it.

## Dependency & Architecture Notes

### Import Direction Rules

```
web/ → server/ (via HTTP only, not direct imports)
web/ → core/types.ts (shared types OK)

server/ → core/ (business logic)
server/ ✗ web/ (never import from web)

core/ → (no internal dependencies, only external libs)
core/ ✗ server/ (never import from server)
core/ ✗ web/ (never import from web)
```

### If You Change X, Also Update Y

| Changed | Also Check/Update |
|---------|-------------------|
| `core/db.ts` schema | Migration logic, `docs/plans/*.md` |
| `core/types.ts` | All files importing those types |
| `server/routes/*.ts` | `docs/api.md`, frontend hooks |
| API response shape | Frontend hooks that consume it |
| Config table structure | CLI config command, Settings UI |
| Commit status enum | UI status display, scheduler logic |

### Configuration

Configuration lives in **SQLite `config` table** (key-value):
- No environment variables required
- No external config files
- Defaults set in `src/core/db.ts` migration
- Access via `/config` API or `gsp config` CLI

## Git Workflow

### Commit Strategy

**Direct to main** with small, conventional commits:

```bash
# Format: type: description
git commit -m "feat: add commit retry button"
git commit -m "fix: scheduler skipping lunch break"
git commit -m "refactor: extract duration calculation"
git commit -m "docs: update API endpoint examples"
git commit -m "test: add scheduler weekend tests"
```

### Commit Types

| Type | Use For |
|------|---------|
| `feat` | New functionality |
| `fix` | Bug fix |
| `refactor` | Code change that doesn't fix bug or add feature |
| `docs` | Documentation only |
| `test` | Adding or fixing tests |
| `chore` | Build, tooling, dependencies |

### Commit Size

Each commit should be **one logical change**:
- ✅ One bug fix
- ✅ One small feature
- ✅ One refactoring step
- ❌ Multiple unrelated fixes
- ❌ Feature + refactoring mixed
- ❌ "WIP" or "various fixes"

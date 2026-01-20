# Product Requirements Document: GSP v3

## Problem Statement

Developers sometimes need to schedule git commits to push at specific times rather than immediately. Current solutions (bash scripts, manual timing) are fragile, lack visibility, and can't handle complex scenarios like cross-repo commits or multi-feature interleaving.

## Target Users

- Solo developers managing commit timing for various reasons
- Teams coordinating scheduled releases
- Developers working across multiple repositories

## Goals

1. **Visibility** — Clear view of what's scheduled, when, and status
2. **Reliability** — Commits push on time with proper error handling
3. **Flexibility** — Support complex workflows (cross-repo, multi-feature)
4. **Simplicity** — Easy to set up, minimal configuration

## Non-Goals

- Real-time collaboration features
- Git hosting (use existing GitHub/GitLab)
- CI/CD pipeline integration (separate concern)

## User Stories

### Core Scheduling

**US-1: Schedule commits from a branch**
> As a developer, I want to select commits from a feature branch and schedule them to push to a target branch over time, so that commits appear at realistic intervals.

Acceptance criteria:
- Select source project and branch
- Select target project and branch
- See list of commits not yet on target
- Select which commits to schedule
- Set start time, durations auto-calculated
- Commits queue with calculated push times

**US-2: View scheduled commits**
> As a developer, I want to see all scheduled commits in a list with their status, so I know what's pending and what's done.

Acceptance criteria:
- List shows: feature tag, commit message, duration, scheduled time, status
- Color-coded status (pending, done, failed)
- Click to expand and see diff
- Auto-refresh every minute

**US-3: Manage queue**
> As a developer, I want to pause, resume, skip, and reorder commits, so I can adjust the schedule as needed.

Acceptance criteria:
- Pause/resume entire queue
- Skip individual commits
- Run individual commits immediately
- Drag-drop reorder (respecting dependencies)
- Inline edit duration and time

### Multi-Feature

**US-4: Interleave multiple features**
> As a developer, I want to schedule commits from multiple features interleaved, so it looks like I'm working on several things.

Acceptance criteria:
- Create multiple features (each with source/target)
- Schedule commits from different features
- Features shown with colored tags
- Order validation within each feature

**US-5: Order validation**
> As a developer, I want the system to prevent invalid commit ordering, so I don't accidentally push a child before its parent.

Acceptance criteria:
- Can't reorder commit before its ancestor in same feature
- UI shows why drag-drop is blocked
- Validation on API prevents invalid state

### Cross-Repo

**US-6: Copy commits across repos**
> As a developer, I want to schedule commits to copy from one repo to another, so I can maintain separate repos with shared code.

Acceptance criteria:
- Source and target can be different projects
- System uses patch to copy changes
- Handles different remotes (GitHub, GitLab)
- Shows error if patch fails to apply

### Configuration

**US-7: Configure work schedule**
> As a developer, I want to set my work hours and breaks, so commits only push during realistic times.

Acceptance criteria:
- Set work start/end time
- Set working days
- Add breaks (lunch, meetings)
- Preview shows week schedule

**US-8: Duration estimation**
> As a developer, I want commit durations estimated from diff size, so I don't have to manually enter times.

Acceptance criteria:
- Auto-calculate based on lines changed
- Configurable formula (base, per-line, max)
- Random offset for natural-looking times
- Can adjust individual commits

### Error Handling

**US-9: Handle push failures**
> As a developer, I want failed commits to retry automatically and notify me if they keep failing, so I don't lose commits.

Acceptance criteria:
- Retry 3 times with backoff
- If still failing, mark as failed
- Continue to next commit
- Show error message in UI
- Manual retry button

### CLI

**US-10: CLI access**
> As a developer, I want to use gsp from command line, so I can script it or use without browser.

Acceptance criteria:
- `gsp serve` starts web UI
- `gsp status` shows queue status
- `gsp list` shows commits
- `gsp add` adds commits (interactive or flags)
- `gsp pause/resume/run` controls queue

## Features by Priority

### P0 — Must Have (MVP)

| Feature | User Stories |
|---------|--------------|
| Commit queue with scheduling | US-1, US-2 |
| Basic queue management | US-3 |
| Work schedule config | US-7 |
| Duration estimation | US-8 |
| Error handling with retry | US-9 |
| CLI basic commands | US-10 |

### P1 — Should Have

| Feature | User Stories |
|---------|--------------|
| Multi-feature interleaving | US-4 |
| Order validation | US-5 |
| Diff viewer in UI | US-2 |
| Drag-drop reorder | US-3 |

### P2 — Nice to Have

| Feature | User Stories |
|---------|--------------|
| Cross-repo commits | US-6 |
| Import from old gsp | - |
| Export/backup queue | - |

## Success Metrics

1. **Reliability** — 99%+ commits push on time (excluding network failures)
2. **Usability** — Add 10 commits to queue in under 2 minutes
3. **Error recovery** — 90%+ transient failures recovered via retry

## Technical Constraints

- Must work offline (except for push operations)
- SQLite for portability (no external DB)
- Node.js 20+ required
- macOS and Linux support (Windows untested)

## Open Questions

1. ~~Should we support WebSocket for real-time updates?~~ **Decision: No, polling is simpler and sufficient**
2. ~~How to handle merge conflicts on cross-repo patches?~~ **Decision: Mark failed, show error, manual resolution**
3. Should we add notification support (desktop/slack)?

## Timeline

| Phase | Scope |
|-------|-------|
| Phase 1 | P0 features — functional MVP |
| Phase 2 | P1 features — full web UI |
| Phase 3 | P2 features — cross-repo, polish |

## Appendix

### Glossary

- **Feature** — A grouping of commits from same source branch, displayed with colored tag
- **Source** — The repo/branch where commits originate
- **Target** — The repo/branch where commits will be pushed
- **Duration** — Estimated "work time" for a commit, used to calculate schedule
- **Order index** — Position in queue, must respect git parent relationships

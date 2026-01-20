# Troubleshooting Guide

## Quick Diagnostics

Before diving into specific issues, run these:

```bash
# Check if everything builds
npm run typecheck && npm run build

# Check database state
sqlite3 data/gsp.db ".tables"
sqlite3 data/gsp.db "SELECT * FROM state"

# Check git repo access
git -C /path/to/repo status
```

## Common Issues

### Build & Compilation

#### `Cannot find module 'X'`

**Cause:** Missing import or typo in path.

**Fix:**
```bash
# Check if dependency exists
npm ls <package-name>

# If missing, install it
npm install <package-name>

# If local import, verify path exists
ls src/core/scheduler.ts  # Does file exist?
```

#### `Type 'X' is not assignable to type 'Y'`

**Cause:** Interface mismatch between what you're passing and what function expects.

**Fix:**
1. Check function signature: what does it expect?
2. Check what you're passing: `console.log(typeof value, value)`
3. Common culprits:
   - `null` vs `undefined`
   - `string` vs `number` (from JSON parsing)
   - Missing optional field that became required

#### `Property 'X' does not exist on type 'Y'`

**Cause:** Accessing field not defined in interface.

**Fix:**
```typescript
// Check interface definition
// In src/core/types.ts or wherever type is defined

// If field should exist, add it to interface
// If field shouldn't exist, you have a typo
```

### Database Issues

#### `SQLITE_ERROR: no such table`

**Cause:** Database not initialized or schema out of sync.

**Fix (dev only):**
```bash
# Delete database and restart — migrations will recreate
rm data/gsp.db
npm run dev
```

#### `SQLITE_CONSTRAINT: FOREIGN KEY constraint failed`

**Cause:** Trying to insert/update record with invalid reference.

**Fix:**
```bash
# Check what foreign keys exist
sqlite3 data/gsp.db ".schema commits"

# Verify parent record exists
sqlite3 data/gsp.db "SELECT * FROM features WHERE id = <feature_id>"
```

#### `SQLITE_BUSY: database is locked`

**Cause:** Multiple processes accessing database simultaneously.

**Fix:**
1. Check for other GSP processes: `ps aux | grep gsp`
2. Kill duplicates: `pkill -f "gsp serve"`
3. If persists, check for zombie SQLite connections

### Git Operations

#### `fatal: not a git repository`

**Cause:** Path doesn't point to valid git repo.

**Fix:**
```bash
# Verify repo exists
ls -la /path/to/repo/.git

# Check project config in database
sqlite3 data/gsp.db "SELECT path FROM projects"
```

#### `error: failed to push some refs`

**Cause:** Remote rejected push (usually outdated local branch).

**Fix:**
1. Check commit status in GSP: marked as `failed`
2. Manual recovery:
   ```bash
   cd /path/to/repo
   git pull --rebase
   # Then retry in GSP
   ```

#### `CONFLICT (content): Merge conflict`

**Cause:** Patch couldn't apply cleanly (cross-repo feature).

**Fix:**
1. GSP marks commit as `failed`
2. Manual resolution:
   ```bash
   cd /target/repo
   git am --abort  # If patch left repo in bad state
   # Apply manually and commit
   ```

### Scheduler Issues

#### Commits Not Pushing on Schedule

**Cause:** Multiple possibilities.

**Diagnose:**
```bash
# Check scheduler state
sqlite3 data/gsp.db "SELECT * FROM state"
# Is running = 0? Scheduler is paused.

# Check commit status
sqlite3 data/gsp.db "SELECT id, status, scheduled_at FROM commits WHERE status = 'pending' ORDER BY scheduled_at LIMIT 5"

# Check if scheduled_at is in the future
# If past but not pushed, scheduler might not be running
```

**Fix:**
```bash
# Resume if paused
gsp resume

# Force process pending commits
gsp run
```

#### Wrong Scheduled Times

**Cause:** Config doesn't match expectations.

**Diagnose:**
```bash
# Check work hours config
sqlite3 data/gsp.db "SELECT * FROM config WHERE key LIKE 'work%'"
```

**Fix:**
```bash
# Update via CLI or UI
gsp config work_start 09:00
gsp config work_end 18:00
```

### Frontend Issues

#### UI Shows Stale Data

**Cause:** Polling not updating or cache issue.

**Fix:**
1. Hard refresh: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows/Linux)
2. Check network tab: are API calls happening every 60s?
3. Check console for errors

#### API Calls Failing (CORS, 404)

**Cause:** Server not running or wrong URL.

**Fix:**
```bash
# Is server running?
curl http://localhost:3000/state

# Check Vite proxy config if in dev mode
# vite.config.ts should proxy /api to backend
```

### CLI Issues

#### `gsp: command not found`

**Cause:** CLI not linked or not in PATH.

**Fix:**
```bash
# Link CLI globally
npm link

# Or run directly
npx tsx src/cli/index.ts status
```

#### CLI Hangs on Command

**Cause:** Waiting for input or stuck on git operation.

**Fix:**
1. `Ctrl+C` to cancel
2. Check if git operation needs credentials:
   ```bash
   git -C /path/to/repo push  # Does this prompt?
   ```
3. Configure git credential helper if needed

## Debugging Techniques

### Inspect Database State

```bash
# All tables and their row counts
sqlite3 data/gsp.db "SELECT name, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=m.name) FROM sqlite_master m WHERE type='table'"

# Recent commits with all fields
sqlite3 data/gsp.db -header -column "SELECT * FROM commits ORDER BY created_at DESC LIMIT 10"

# Failed commits and their errors
sqlite3 data/gsp.db "SELECT id, hash, error_message FROM commits WHERE status = 'failed'"
```

### Trace Git Operations

Add logging to `src/core/git.ts`:

```typescript
// Temporary debugging
console.log('[GIT]', operation, repoPath, args);
```

### Check Scheduler Calculations

```typescript
// In scheduler.ts, temporarily add:
console.log('[SCHEDULER] Input:', { startTime, duration, config });
console.log('[SCHEDULER] Output:', result);
```

### Network Debugging

```bash
# Watch API calls
curl -v http://localhost:3000/commits

# Check what server receives
# Add to route handler:
console.log('[API] Request:', req.method, req.path, req.body);
```

## Recovery Procedures

### Reset to Clean State (Dev Only)

```bash
# Nuclear option — delete all data
rm -rf data/
npm run dev  # Recreates database
```

### Fix Corrupted Database

```bash
# Export data
sqlite3 data/gsp.db ".dump" > backup.sql

# Recreate
rm data/gsp.db
sqlite3 data/gsp.db < backup.sql
```

### Recover from Bad Git State

```bash
cd /affected/repo

# Check status
git status

# If mid-merge/rebase
git merge --abort
git rebase --abort
git am --abort

# If need to reset
git reset --hard HEAD
```

## When to Ask for Help

If you've tried the above and still stuck:

1. Capture the error message exactly
2. Note what operation triggered it
3. Check recent changes to the codebase
4. Search existing issues for similar problems

## Logs Location

GSP logs operations to the `logs` table:

```bash
# Recent operations
sqlite3 data/gsp.db "SELECT * FROM logs ORDER BY created_at DESC LIMIT 20"

# Failed operations only
sqlite3 data/gsp.db "SELECT * FROM logs WHERE success = 0"
```

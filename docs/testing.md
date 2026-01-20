# Testing Guide

## Philosophy

**Be pragmatic.** Test what matters, skip what doesn't. Tests should catch bugs, not create busywork.

## What to Test

### Always Test
- Scheduler calculations (work hours, breaks, weekends)
- Duration estimation formula
- Patcher operations (cross-repo commits)
- Order validation logic
- Git operation error handling

### Skip Testing
- Simple CRUD endpoints with no logic
- Direct database pass-through
- UI components (unless complex state)
- Configuration getters/setters

### Gray Area — Use Judgment
- API endpoints with validation → test the validation
- Hooks with derived state → test if logic is non-trivial
- Error boundaries → test if recovery matters

## Test Structure

### File Organization

```
src/
├── core/
│   ├── scheduler.ts
│   ├── scheduler.test.ts      # Colocated with source
│   ├── estimator.ts
│   ├── estimator.test.ts
│   └── __fixtures__/          # Shared test data
│       ├── commits.ts
│       └── config.ts
├── server/
│   └── routes/
│       ├── commits.ts
│       └── commits.test.ts    # Integration tests
```

### Test File Template

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('moduleName', () => {
  // Setup if needed
  beforeEach(() => {
    // Reset state, create fixtures
  });

  afterEach(() => {
    // Cleanup
    vi.restoreAllMocks();
  });

  describe('functionName', () => {
    it('does expected thing in normal case', () => {
      const result = functionName(normalInput);
      expect(result).toBe(expectedOutput);
    });

    it('handles edge case', () => {
      const result = functionName(edgeInput);
      expect(result).toBe(edgeOutput);
    });

    it('throws on invalid input', () => {
      expect(() => functionName(badInput)).toThrow();
    });
  });
});
```

## Mocking Strategies

### Module-Level Mocks (Unit Tests)

For isolating a module from its dependencies:

```typescript
import { vi, describe, it, expect } from 'vitest';
import { pushCommit } from './git';

// Mock simple-git before importing module under test
vi.mock('simple-git', () => ({
  default: () => ({
    push: vi.fn().mockResolvedValue({ pushed: [] }),
    log: vi.fn().mockResolvedValue({ all: [] }),
  }),
}));

describe('git operations', () => {
  it('pushes commit successfully', async () => {
    const result = await pushCommit('/repo', 'abc123');
    expect(result.success).toBe(true);
  });
});
```

### Dependency Injection (When Cleaner)

Pass dependencies as parameters for easier testing:

```typescript
// In source
export function calculatePushTime(
  startTime: Date,
  duration: number,
  config: WorkConfig = getDefaultConfig()
): Date {
  // ...
}

// In test — inject mock config
it('skips lunch break', () => {
  const config = {
    workStart: '09:00',
    workEnd: '17:00',
    breaks: [{ start: '12:00', end: '13:00' }]
  };

  const result = calculatePushTime(noon, 60, config);
  expect(result.getHours()).toBe(13); // After lunch
});
```

### Real Fixtures (Integration Tests)

For git operations, use actual temp repos:

```typescript
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import simpleGit from 'simple-git';

describe('git integration', () => {
  let testRepoPath: string;
  let git: SimpleGit;

  beforeEach(async () => {
    // Create temp directory
    testRepoPath = mkdtempSync(join(tmpdir(), 'gsp-test-'));
    git = simpleGit(testRepoPath);

    // Initialize repo with test commit
    await git.init();
    await git.addConfig('user.email', 'test@test.com');
    await git.addConfig('user.name', 'Test');

    // Create initial commit
    writeFileSync(join(testRepoPath, 'file.txt'), 'content');
    await git.add('.');
    await git.commit('initial');
  });

  afterEach(() => {
    // Cleanup
    rmSync(testRepoPath, { recursive: true, force: true });
  });

  it('gets commit log', async () => {
    const log = await getCommitLog(testRepoPath, 10);
    expect(log).toHaveLength(1);
    expect(log[0].message).toBe('initial');
  });
});
```

### Database Fixtures

For SQLite, use in-memory database:

```typescript
import Database from 'better-sqlite3';
import { initializeSchema } from '../core/db';

describe('database operations', () => {
  let db: Database.Database;

  beforeEach(() => {
    // In-memory database for isolation
    db = new Database(':memory:');
    initializeSchema(db);

    // Seed test data
    db.prepare(`
      INSERT INTO projects (path, name) VALUES (?, ?)
    `).run('/test/repo', 'test-project');
  });

  afterEach(() => {
    db.close();
  });

  it('retrieves project by path', () => {
    const project = getProjectByPath(db, '/test/repo');
    expect(project.name).toBe('test-project');
  });
});
```

## Common Test Scenarios

### Scheduler Tests

```typescript
describe('scheduler', () => {
  describe('calculateNextPushTime', () => {
    it('advances to next work day from Friday evening', () => {
      const friday5pm = new Date('2026-01-23T17:00:00');
      const result = calculateNextPushTime(friday5pm, 60);

      // Should be Monday
      expect(result.getDay()).toBe(1);
      expect(result.getHours()).toBeGreaterThanOrEqual(9);
    });

    it('skips lunch break', () => {
      const beforeLunch = new Date('2026-01-20T11:30:00');
      const result = calculateNextPushTime(beforeLunch, 60);

      // 30 min before lunch + 60 min duration = after 1pm
      expect(result.getHours()).toBeGreaterThanOrEqual(13);
    });

    it('handles duration longer than work day', () => {
      const morning = new Date('2026-01-20T09:00:00');
      const result = calculateNextPushTime(morning, 600); // 10 hours

      // Should spill to next day
      expect(result.getDate()).toBeGreaterThan(20);
    });
  });
});
```

### Estimator Tests

```typescript
describe('estimator', () => {
  describe('estimateDuration', () => {
    it('returns base duration for small diffs', () => {
      const duration = estimateDuration(5); // 5 lines
      expect(duration).toBeGreaterThanOrEqual(15); // min base
    });

    it('scales with diff size', () => {
      const small = estimateDuration(10);
      const large = estimateDuration(100);
      expect(large).toBeGreaterThan(small);
    });

    it('caps at maximum duration', () => {
      const duration = estimateDuration(10000); // huge diff
      expect(duration).toBeLessThanOrEqual(120); // max cap
    });
  });
});
```

### API Endpoint Tests

```typescript
import request from 'supertest';
import { createApp } from '../server';

describe('commits API', () => {
  let app: Express;
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    initializeSchema(db);
    app = createApp(db);
  });

  describe('GET /commits', () => {
    it('returns empty array when no commits', async () => {
      const res = await request(app).get('/commits');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('returns commits in order', async () => {
      // Seed data
      seedCommits(db, [
        { hash: 'abc', order_index: 1 },
        { hash: 'def', order_index: 0 },
      ]);

      const res = await request(app).get('/commits');

      expect(res.body[0].hash).toBe('def'); // Lower index first
      expect(res.body[1].hash).toBe('abc');
    });
  });

  describe('POST /commits/:id/retry', () => {
    it('resets failed commit to pending', async () => {
      const id = seedCommit(db, { status: 'failed' });

      const res = await request(app).post(`/commits/${id}/retry`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('pending');
    });

    it('returns 404 for non-existent commit', async () => {
      const res = await request(app).post('/commits/999/retry');
      expect(res.status).toBe(404);
    });
  });
});
```

## Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- scheduler.test.ts

# Run tests matching pattern
npm test -- --grep "skips weekend"

# Run with coverage
npm test -- --coverage

# Watch mode during development
npm test -- --watch
```

## Test Naming Conventions

```typescript
// Good: describes behavior
it('skips weekends when calculating push time', () => {});
it('returns 404 when commit not found', () => {});
it('retries failed push up to 3 times', () => {});

// Bad: describes implementation
it('calls Date.getDay()', () => {});
it('uses SELECT query', () => {});
it('loops 3 times', () => {});
```

## Debugging Failed Tests

1. **Check test isolation** — Does it pass alone but fail with others? Shared state issue.
2. **Check async handling** — Missing `await`? Timer not advanced?
3. **Check mocks** — Mock not reset between tests? Wrong return value?
4. **Add console.log** — Sometimes simplest. Remove before commit.

```typescript
// Temporarily add for debugging
it('something fails', () => {
  const result = doThing();
  console.log('DEBUG:', JSON.stringify(result, null, 2));
  expect(result).toBe(expected);
});
```

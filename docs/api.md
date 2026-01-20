# GSP API Reference

Base URL: `http://localhost:3847/api`

All responses use JSON. Field names use snake_case.

## State

### GET /state

Get current scheduler state.

**Response:**
```json
{
  "running": true,
  "last_run": "2026-01-20T12:47:00Z",
  "pending_count": 18,
  "next_scheduled": "2026-01-20T14:32:00Z"
}
```

### POST /state/pause

Pause the scheduler.

**Response:**
```json
{
  "running": false
}
```

### POST /state/resume

Resume the scheduler.

**Response:**
```json
{
  "running": true
}
```

### POST /state/run

Process all due commits immediately.

**Response:**
```json
{
  "processed": 3,
  "total": 18
}
```

---

## Projects

### GET /projects

List all projects.

**Response:**
```json
[
  {
    "id": 1,
    "name": "my-project",
    "path": "/home/user/projects/my-project",
    "remote_url": "git@github.com:user/my-project.git",
    "created_at": "2026-01-15T10:00:00Z"
  }
]
```

### POST /projects

Add a project.

**Request:**
```json
{
  "name": "my-project",
  "path": "/home/user/projects/my-project",
  "remote_url": "git@github.com:user/my-project.git"
}
```

**Response:** Created project object.

### GET /projects/:id

Get single project.

### DELETE /projects/:id

Remove project (fails if has features).

### GET /projects/:id/branches

List branches for a project.

**Response:**
```json
{
  "branches": ["main", "dev", "feature/new-api"],
  "current": "dev"
}
```

### GET /projects/:id/commits

Get commits from a branch.

**Query params:**
- `branch` (required) — Branch name
- `limit` — Max commits (default: 50)
- `not_on_branch` — Filter commits not on this branch

**Response:**
```json
[
  {
    "hash": "a4243ca7b8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3",
    "message": "feat: add API validation",
    "author": "User Name",
    "date": "2026-01-19T14:00:00Z"
  }
]
```

---

## Features

### GET /features

List all features.

**Response:**
```json
[
  {
    "id": 1,
    "name": "new-feature",
    "color": "#3b82f6",
    "source_project_id": 1,
    "source_branch": "feature/new-api",
    "target_project_id": 1,
    "target_branch": "dev",
    "created_at": "2026-01-19T10:00:00Z"
  }
]
```

### POST /features

Create a feature.

**Request:**
```json
{
  "name": "new-feature",
  "color": "#3b82f6",
  "source_project_id": 1,
  "source_branch": "feature/new-api",
  "target_project_id": 1,
  "target_branch": "dev"
}
```

### PATCH /features/:id

Update feature (name, color).

### DELETE /features/:id

Delete feature (fails if has pending commits).

---

## Commits

### GET /commits

List commits in queue.

**Query params:**
- `status` — Filter by status (pending, in_progress, done, failed, skipped)
- `feature_id` — Filter by feature

**Response:**
```json
[
  {
    "id": 1,
    "feature_id": 1,
    "hash": "a4243ca7b8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3",
    "target_hash": null,
    "message": "feat: add API validation",
    "diff": "diff --git a/src/api.py ...",
    "lines_changed": 99,
    "duration_minutes": 45,
    "scheduled_at": "2026-01-20T14:32:00Z",
    "status": "pending",
    "retries": 0,
    "error_message": null,
    "pushed_at": null,
    "order_index": 0,
    "parent_commit_id": null,
    "created_at": "2026-01-19T14:00:00Z"
  }
]
```

### POST /commits

Add commits to queue.

**Request:**
```json
{
  "feature_id": 1,
  "commits": [
    { "hash": "a4243ca...", "message": "feat: add API", "duration_minutes": 45 },
    { "hash": "d63cd6a...", "message": "fix: bug", "duration_minutes": 55 }
  ],
  "start_at": "2026-01-21T09:00:00Z"
}
```

**Response:** Array of created commits with calculated schedules.

### GET /commits/:id

Get single commit with full diff.

### PATCH /commits/:id

Update commit.

**Request:**
```json
{
  "duration_minutes": 60,
  "scheduled_at": "2026-01-20T15:00:00Z"
}
```

### DELETE /commits/:id

Remove commit from queue.

### POST /commits/:id/run

Push commit immediately.

**Response:**
```json
{
  "id": 1,
  "status": "done",
  "target_hash": "b5354db..."
}
```

### POST /commits/:id/retry

Retry a failed commit (resets to pending status).

### POST /commits/:id/skip

Skip commit (marks as skipped).

### POST /commits/reorder

Reorder a single commit (drag-drop).

**Request:**
```json
{
  "commit_id": 1,
  "new_order_index": 3
}
```

**Response:** Array of all commits with updated order indices.

**Error (409):** If reorder violates parent-child constraints:
```json
{
  "error": "Cannot move commit before its parent commit"
}
```

---

## Config

### GET /config

Get all configuration.

**Response:**
```json
{
  "work_start": "09:00",
  "work_end": "18:00",
  "work_days": [1, 2, 3, 4, 5],
  "breaks": [
    { "name": "Lunch", "start": "12:00", "end": "13:00" }
  ],
  "base_minutes": 15,
  "minutes_per_10_lines": 1,
  "max_minutes": 240,
  "random_offset_minutes": 3
}
```

### PATCH /config

Update configuration.

**Request:**
```json
{
  "work_start": "10:00",
  "breaks": [
    { "name": "Lunch", "start": "13:00", "end": "14:00" }
  ]
}
```

---

## Logs

### GET /logs

Get operation logs.

**Query params:**
- `limit` — Max results (default: 100)
- `commit_id` — Filter by commit

**Response:**
```json
[
  {
    "id": 1,
    "commit_id": 5,
    "action": "push",
    "message": "Pushed to origin/dev",
    "created_at": "2026-01-20T12:47:00Z"
  },
  {
    "id": 2,
    "commit_id": 6,
    "action": "fail",
    "message": "Patch conflict in src/api.py",
    "created_at": "2026-01-20T12:48:00Z"
  }
]
```

**Log actions:** `push`, `skip`, `retry`, `fail`, `schedule`, `reorder`

---

## Error Responses

All errors return appropriate HTTP status codes with JSON body:

```json
{
  "error": "Commit not found",
  "details": { "id": 999 }
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request (validation error) |
| 404 | Resource not found |
| 409 | Conflict (e.g., order validation failed) |
| 500 | Internal server error |

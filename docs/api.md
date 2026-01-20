# API Reference

Base URL: `http://localhost:3847/api`

## State

### GET /state

Get current app state.

**Response:**
```json
{
  "mode": "running",
  "lastPushAt": "2026-01-20T12:47:00Z",
  "pending": 18,
  "done": 6,
  "failed": 0,
  "nextPush": "2026-01-20T14:32:00Z"
}
```

### POST /state/pause

Pause the scheduler.

**Response:**
```json
{
  "mode": "paused",
  "pausedAt": "2026-01-20T13:00:00Z"
}
```

### POST /state/resume

Resume the scheduler.

**Request (optional):**
```json
{
  "recalculateFrom": "2026-01-20T14:00:00Z"
}
```

**Response:**
```json
{
  "mode": "running"
}
```

### POST /state/run

Process all due commits immediately.

**Response:**
```json
{
  "processed": 3,
  "success": 2,
  "failed": 1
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
    "name": "mojob-django",
    "path": "/Users/todmy/mojob/mojob-django",
    "remoteUrl": "git@github.com:example/mojob-django.git",
    "createdAt": "2026-01-15T10:00:00Z"
  }
]
```

### POST /projects

Add a project.

**Request:**
```json
{
  "name": "mojob-django",
  "path": "/Users/todmy/mojob/mojob-django",
  "remoteUrl": "git@github.com:example/mojob-django.git"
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
  "branches": ["main", "dev", "feat/platsbanken-json-api"],
  "current": "dev"
}
```

### GET /projects/:id/commits

Get commits from a branch.

**Query params:**
- `branch` (required) — Branch name
- `limit` — Max commits (default: 50)
- `notOnBranch` — Filter commits not on this branch

**Response:**
```json
[
  {
    "hash": "a4243ca",
    "message": "feat(arbetsformedlingen): add API credential validation",
    "author": "Todmy",
    "date": "2026-01-19T14:00:00Z",
    "linesChanged": 99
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
    "name": "platsbanken-api",
    "color": "#3b82f6",
    "sourceProjectId": 1,
    "sourceBranch": "feat/platsbanken-json-api",
    "targetProjectId": 1,
    "targetBranch": "dev",
    "createdAt": "2026-01-19T10:00:00Z"
  }
]
```

### POST /features

Create a feature.

**Request:**
```json
{
  "name": "platsbanken-api",
  "color": "#3b82f6",
  "sourceProjectId": 1,
  "sourceBranch": "feat/platsbanken-json-api",
  "targetProjectId": 1,
  "targetBranch": "dev"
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
- `status` — Filter by status (pending, done, failed, skipped)
- `featureId` — Filter by feature
- `limit` — Max results (default: 100)
- `offset` — Pagination offset

**Response:**
```json
[
  {
    "id": 1,
    "featureId": 1,
    "feature": {
      "id": 1,
      "name": "platsbanken-api",
      "color": "#3b82f6"
    },
    "hash": "a4243ca",
    "targetHash": null,
    "message": "feat(arbetsformedlingen): add API credential validation",
    "linesChanged": 99,
    "durationMinutes": 45,
    "scheduledAt": "2026-01-20T14:32:00Z",
    "status": "pending",
    "retries": 0,
    "errorMessage": null,
    "pushedAt": null,
    "orderIndex": 0,
    "parentCommitId": null,
    "createdAt": "2026-01-19T14:00:00Z"
  }
]
```

### POST /commits

Add commits to queue.

**Request:**
```json
{
  "featureId": 1,
  "commits": [
    { "hash": "a4243ca", "durationMinutes": 45 },
    { "hash": "d63cd6a", "durationMinutes": 55 }
  ],
  "startAt": "2026-01-21T09:00:00Z"
}
```

**Response:** Array of created commits with calculated schedules.

### GET /commits/:id

Get single commit with full diff.

**Response:**
```json
{
  "id": 1,
  "hash": "a4243ca",
  "message": "feat(arbetsformedlingen): add API credential validation",
  "diff": "diff --git a/src/api.py ...",
  "...": "other fields"
}
```

### PATCH /commits/:id

Update commit.

**Request:**
```json
{
  "durationMinutes": 60,
  "scheduledAt": "2026-01-20T15:00:00Z"
}
```

### DELETE /commits/:id

Remove commit from queue.

### POST /commits/:id/run

Push commit immediately.

**Response:**
```json
{
  "success": true,
  "targetHash": "b5354db"
}
```

Or on failure:
```json
{
  "success": false,
  "error": "Patch conflict in src/api.py"
}
```

### POST /commits/:id/retry

Retry a failed commit.

### POST /commits/:id/skip

Skip commit, continue queue.

### POST /commits/reorder

Reorder commits (drag-drop).

**Request:**
```json
{
  "commits": [
    { "id": 1, "orderIndex": 0, "scheduledAt": "2026-01-20T14:32:00Z" },
    { "id": 3, "orderIndex": 1, "scheduledAt": "2026-01-20T15:17:00Z" },
    { "id": 2, "orderIndex": 2, "scheduledAt": "2026-01-20T16:02:00Z" }
  ]
}
```

**Response:** `{ "success": true }` or validation error if order violates parent constraints.

---

## Config

### GET /config

Get all configuration.

**Response:**
```json
{
  "workStart": "09:00",
  "workEnd": "18:00",
  "workDays": [1, 2, 3, 4, 5],
  "breaks": [
    { "start": "13:00", "end": "14:00", "name": "lunch" },
    { "start": "15:30", "end": "16:00", "name": "daily" }
  ],
  "durationBase": 15,
  "durationPerLines": 1,
  "durationMax": 240,
  "durationOffset": 3
}
```

### PATCH /config

Update configuration.

**Request:**
```json
{
  "workStart": "10:00",
  "breaks": [
    { "start": "13:00", "end": "14:00", "name": "lunch" }
  ]
}
```

---

## Logs

### GET /logs

Get operation logs.

**Query params:**
- `limit` — Max results (default: 100)
- `commitId` — Filter by commit

**Response:**
```json
[
  {
    "id": 1,
    "commitId": 5,
    "action": "push",
    "message": "Pushed to origin/dev",
    "createdAt": "2026-01-20T12:47:00Z"
  },
  {
    "id": 2,
    "commitId": 6,
    "action": "fail",
    "message": "Patch conflict in src/api.py",
    "createdAt": "2026-01-20T12:48:00Z"
  }
]
```

---

## Error Responses

All errors return appropriate HTTP status codes:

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
| 409 | Conflict (e.g., order violation) |
| 500 | Internal server error |

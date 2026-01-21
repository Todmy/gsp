/**
 * SQLite database connection and schema management
 */

import path from 'path';
import os from 'os';
import fs from 'fs';
import { createDatabase, type DatabaseInstance } from './db-adapter.js';
import type {
  Project,
  CreateProjectInput,
  Feature,
  CreateFeatureInput,
  QueuedCommit,
  CreateCommitInput,
  UpdateCommitInput,
  LogEntry,
  CreateLogInput,
  ConfigRow,
} from './types.js';

let db: DatabaseInstance | null = null;

/**
 * Get default data directory
 * Uses ~/.config/gsp-data/ for consistent location across runs
 */
function getDefaultDataDir(): string {
  return path.join(os.homedir(), '.config', 'gsp-data');
}

/**
 * Get database path based on environment
 */
function getDbPath(): string {
  const dataDir = process.env.GSP_DATA_DIR || getDefaultDataDir();
  return path.join(dataDir, 'gsp.db');
}

/**
 * Create README file explaining the data directory
 */
function createReadme(dir: string): void {
  const readmePath = path.join(dir, 'README.txt');
  if (fs.existsSync(readmePath)) return;

  const content = `GSP (Git Scheduled Push) Data Directory
========================================

This folder contains data for the GSP application.

Files:
  - gsp.db         SQLite database with commits queue, projects, and config
  - gsp.db-wal     Write-ahead log (temporary, safe to delete when gsp is stopped)
  - gsp.db-shm     Shared memory file (temporary, safe to delete when gsp is stopped)

Location: ~/.config/gsp-data/

To use a different location, set the GSP_DATA_DIR environment variable:
  export GSP_DATA_DIR=/path/to/custom/location
  gsp serve

More info: https://github.com/Todmy/gsp
`;

  fs.writeFileSync(readmePath, content);
}

/**
 * Initialize database connection and create schema
 */
export function initDb(dbPath?: string): DatabaseInstance {
  if (db) return db;

  const resolvedPath = dbPath || getDbPath();

  // Ensure data directory exists
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Create README explaining the data directory
  createReadme(dir);

  db = createDatabase(resolvedPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createSchema(db);
  seedDefaults(db);

  return db;
}

/**
 * Get existing database connection or initialize
 */
export function getDb(): DatabaseInstance {
  if (!db) {
    return initDb();
  }
  return db;
}

/**
 * Close database connection
 */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * Create database schema
 */
function createSchema(database: DatabaseInstance): void {
  database.exec(`
    -- Projects (git repositories)
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      path TEXT NOT NULL UNIQUE,
      remote_url TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Features (commit groupings)
    CREATE TABLE IF NOT EXISTS features (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      source_project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      source_branch TEXT NOT NULL,
      target_project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      target_branch TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Commits queue
    CREATE TABLE IF NOT EXISTS commits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feature_id INTEGER NOT NULL REFERENCES features(id) ON DELETE CASCADE,
      hash TEXT NOT NULL,
      target_hash TEXT,
      message TEXT NOT NULL,
      diff TEXT,
      lines_changed INTEGER,
      duration_minutes INTEGER NOT NULL DEFAULT 15,
      scheduled_at TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      retries INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      pushed_at TEXT,
      order_index INTEGER NOT NULL,
      parent_commit_id INTEGER REFERENCES commits(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- Operation logs
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commit_id INTEGER REFERENCES commits(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      message TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- App state (key-value)
    CREATE TABLE IF NOT EXISTS state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Configuration (key-value)
    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Indexes for common queries
    CREATE INDEX IF NOT EXISTS idx_commits_status ON commits(status);
    CREATE INDEX IF NOT EXISTS idx_commits_scheduled ON commits(scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_commits_feature ON commits(feature_id);
    CREATE INDEX IF NOT EXISTS idx_commits_order ON commits(order_index);
    CREATE INDEX IF NOT EXISTS idx_logs_commit ON logs(commit_id);
  `);
}

/**
 * Seed default configuration values
 */
function seedDefaults(database: DatabaseInstance): void {
  const defaults: Record<string, string> = {
    work_start: '09:00',
    work_end: '18:00',
    work_days: JSON.stringify([1, 2, 3, 4, 5]), // Monday - Friday
    breaks: JSON.stringify([{ name: 'Lunch', start: '12:00', end: '13:00' }]),
    base_minutes: '15',
    minutes_per_10_lines: '1',
    max_minutes: '240',
    random_offset_minutes: '3',
  };

  const stateDefaults: Record<string, string> = {
    running: 'true',
    last_run: '',
  };

  const insertConfig = database.prepare(
    'INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)'
  );

  const insertState = database.prepare(
    'INSERT OR IGNORE INTO state (key, value) VALUES (?, ?)'
  );

  for (const [key, value] of Object.entries(defaults)) {
    insertConfig.run(key, value);
  }

  for (const [key, value] of Object.entries(stateDefaults)) {
    insertState.run(key, value);
  }
}

// === Project Operations ===

export function getAllProjects(): Project[] {
  return getDb().prepare('SELECT * FROM projects ORDER BY name').all() as Project[];
}

export function getProjectById(id: number): Project | undefined {
  return getDb().prepare('SELECT * FROM projects WHERE id = ?').get(id) as Project | undefined;
}

export function getProjectByPath(projectPath: string): Project | undefined {
  return getDb().prepare('SELECT * FROM projects WHERE path = ?').get(projectPath) as Project | undefined;
}

export function createProject(input: CreateProjectInput): Project {
  const result = getDb().prepare(
    'INSERT INTO projects (name, path, remote_url) VALUES (?, ?, ?) RETURNING *'
  ).get(input.name, input.path, input.remote_url || null) as Project;
  return result;
}

export function deleteProject(id: number): boolean {
  const result = getDb().prepare('DELETE FROM projects WHERE id = ?').run(id);
  return result.changes > 0;
}

// === Feature Operations ===

export function getAllFeatures(): Feature[] {
  return getDb().prepare('SELECT * FROM features ORDER BY created_at DESC').all() as Feature[];
}

export function getFeatureById(id: number): Feature | undefined {
  return getDb().prepare('SELECT * FROM features WHERE id = ?').get(id) as Feature | undefined;
}

export function createFeature(input: CreateFeatureInput): Feature {
  const result = getDb().prepare(`
    INSERT INTO features (name, color, source_project_id, source_branch, target_project_id, target_branch)
    VALUES (?, ?, ?, ?, ?, ?)
    RETURNING *
  `).get(
    input.name,
    input.color,
    input.source_project_id,
    input.source_branch,
    input.target_project_id,
    input.target_branch
  ) as Feature;
  return result;
}

export function updateFeature(id: number, updates: Partial<CreateFeatureInput>): Feature | undefined {
  const feature = getFeatureById(id);
  if (!feature) return undefined;

  const fields: string[] = [];
  const values: unknown[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return feature;

  values.push(id);
  return getDb().prepare(
    `UPDATE features SET ${fields.join(', ')} WHERE id = ? RETURNING *`
  ).get(...values) as Feature;
}

export function deleteFeature(id: number): boolean {
  const result = getDb().prepare('DELETE FROM features WHERE id = ?').run(id);
  return result.changes > 0;
}

// === Commit Operations ===

export function getAllCommits(): QueuedCommit[] {
  return getDb().prepare(
    'SELECT * FROM commits ORDER BY order_index ASC'
  ).all() as QueuedCommit[];
}

export function getCommitsByStatus(status: string): QueuedCommit[] {
  return getDb().prepare(
    'SELECT * FROM commits WHERE status = ? ORDER BY order_index ASC'
  ).all(status) as QueuedCommit[];
}

export function getCommitsByFeature(featureId: number): QueuedCommit[] {
  return getDb().prepare(
    'SELECT * FROM commits WHERE feature_id = ? ORDER BY order_index ASC'
  ).all(featureId) as QueuedCommit[];
}

export function getCommitById(id: number): QueuedCommit | undefined {
  return getDb().prepare('SELECT * FROM commits WHERE id = ?').get(id) as QueuedCommit | undefined;
}

export function getPendingCommits(): QueuedCommit[] {
  return getDb().prepare(`
    SELECT * FROM commits
    WHERE status = 'pending'
    ORDER BY order_index ASC
  `).all() as QueuedCommit[];
}

export function getNextScheduledCommit(): QueuedCommit | undefined {
  return getDb().prepare(`
    SELECT * FROM commits
    WHERE status = 'pending' AND scheduled_at IS NOT NULL
    ORDER BY scheduled_at ASC
    LIMIT 1
  `).get() as QueuedCommit | undefined;
}

export function getMaxOrderIndex(): number {
  const result = getDb().prepare(
    'SELECT MAX(order_index) as max_index FROM commits'
  ).get() as { max_index: number | null };
  return result.max_index ?? -1;
}

export function createCommit(input: CreateCommitInput): QueuedCommit {
  const orderIndex = getMaxOrderIndex() + 1;

  const result = getDb().prepare(`
    INSERT INTO commits (
      feature_id, hash, message, diff, lines_changed,
      duration_minutes, scheduled_at, parent_commit_id, order_index
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *
  `).get(
    input.feature_id,
    input.hash,
    input.message,
    input.diff || null,
    input.lines_changed || null,
    input.duration_minutes,
    input.scheduled_at || null,
    input.parent_commit_id || null,
    orderIndex
  ) as QueuedCommit;

  return result;
}

export function updateCommit(id: number, updates: UpdateCommitInput): QueuedCommit | undefined {
  const commit = getCommitById(id);
  if (!commit) return undefined;

  const fields: string[] = [];
  const values: unknown[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return commit;

  values.push(id);
  return getDb().prepare(
    `UPDATE commits SET ${fields.join(', ')} WHERE id = ? RETURNING *`
  ).get(...values) as QueuedCommit;
}

export function markCommitDone(id: number, targetHash: string): QueuedCommit | undefined {
  return getDb().prepare(`
    UPDATE commits
    SET status = 'done', target_hash = ?, pushed_at = datetime('now')
    WHERE id = ?
    RETURNING *
  `).get(targetHash, id) as QueuedCommit | undefined;
}

export function markCommitFailed(id: number, errorMessage: string): QueuedCommit | undefined {
  return getDb().prepare(`
    UPDATE commits
    SET status = 'failed', error_message = ?, retries = retries + 1
    WHERE id = ?
    RETURNING *
  `).get(errorMessage, id) as QueuedCommit | undefined;
}

export function deleteCommit(id: number): boolean {
  const result = getDb().prepare('DELETE FROM commits WHERE id = ?').run(id);
  return result.changes > 0;
}

export function reorderCommit(id: number, newOrderIndex: number): void {
  const commit = getCommitById(id);
  if (!commit) return;

  const oldIndex = commit.order_index;

  if (newOrderIndex > oldIndex) {
    // Moving down: shift commits between old and new position up
    getDb().prepare(`
      UPDATE commits
      SET order_index = order_index - 1
      WHERE order_index > ? AND order_index <= ?
    `).run(oldIndex, newOrderIndex);
  } else if (newOrderIndex < oldIndex) {
    // Moving up: shift commits between new and old position down
    getDb().prepare(`
      UPDATE commits
      SET order_index = order_index + 1
      WHERE order_index >= ? AND order_index < ?
    `).run(newOrderIndex, oldIndex);
  }

  getDb().prepare('UPDATE commits SET order_index = ? WHERE id = ?').run(newOrderIndex, id);
}

// === Log Operations ===

export function getLogs(limit = 100): LogEntry[] {
  return getDb().prepare(
    'SELECT * FROM logs ORDER BY created_at DESC LIMIT ?'
  ).all(limit) as LogEntry[];
}

export function getLogsByCommit(commitId: number): LogEntry[] {
  return getDb().prepare(
    'SELECT * FROM logs WHERE commit_id = ? ORDER BY created_at DESC'
  ).all(commitId) as LogEntry[];
}

export function createLog(input: CreateLogInput): LogEntry {
  return getDb().prepare(`
    INSERT INTO logs (commit_id, action, message)
    VALUES (?, ?, ?)
    RETURNING *
  `).get(input.commit_id || null, input.action, input.message || null) as LogEntry;
}

// === State Operations ===

export function getState(key: string): string | undefined {
  const row = getDb().prepare('SELECT value FROM state WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function setState(key: string, value: string): void {
  getDb().prepare(
    'INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)'
  ).run(key, value);
}

export function isRunning(): boolean {
  return getState('running') === 'true';
}

export function setRunning(running: boolean): void {
  setState('running', running ? 'true' : 'false');
}

// === Config Operations ===

export function getConfig(key: string): string | undefined {
  const row = getDb().prepare('SELECT value FROM config WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function setConfig(key: string, value: string): void {
  getDb().prepare(
    'INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)'
  ).run(key, value);
}

export function getAllConfig(): ConfigRow[] {
  return getDb().prepare('SELECT * FROM config').all() as ConfigRow[];
}

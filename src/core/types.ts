/**
 * Core type definitions for GSP
 */

// === Project Types ===

export interface Project {
  id: number;
  name: string;
  path: string;
  remote_url: string | null;
  created_at: string;
}

export interface CreateProjectInput {
  name: string;
  path: string;
  remote_url?: string;
}

// === Feature Types ===

export interface Feature {
  id: number;
  name: string;
  color: string;
  source_project_id: number;
  source_branch: string;
  target_project_id: number;
  target_branch: string;
  created_at: string;
}

export interface CreateFeatureInput {
  name: string;
  color: string;
  source_project_id: number;
  source_branch: string;
  target_project_id: number;
  target_branch: string;
}

// === Commit Types ===

export type CommitStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';

export interface QueuedCommit {
  id: number;
  feature_id: number;
  hash: string;
  target_hash: string | null;
  message: string;
  diff: string | null;
  lines_changed: number | null;
  duration_minutes: number;
  scheduled_at: string | null;
  status: CommitStatus;
  retries: number;
  error_message: string | null;
  pushed_at: string | null;
  order_index: number;
  parent_commit_id: number | null;
  created_at: string;
}

export interface CreateCommitInput {
  feature_id: number;
  hash: string;
  message: string;
  diff?: string;
  lines_changed?: number;
  duration_minutes: number;
  scheduled_at?: string;
  parent_commit_id?: number;
}

export interface UpdateCommitInput {
  duration_minutes?: number;
  scheduled_at?: string;
  status?: CommitStatus;
  error_message?: string;
  target_hash?: string;
  order_index?: number;
}

// === Git Types ===

export interface CommitInfo {
  hash: string;
  message: string;
  author: string;
  date: string;
  body?: string;
}

export interface DiffStats {
  insertions: number;
  deletions: number;
  files: number;
}

export interface PushResult {
  success: boolean;
  branch: string;
  remote: string;
  error?: string;
}

export interface CherryPickResult {
  success: boolean;
  newHash?: string;
  error?: string;
  conflictFiles?: string[];
}

// === Scheduler Types ===

export interface WorkConfig {
  work_start: string;  // HH:MM format
  work_end: string;    // HH:MM format
  work_days: number[]; // 0 = Sunday, 6 = Saturday
  breaks: Break[];
}

export interface Break {
  name: string;
  start: string;  // HH:MM format
  end: string;    // HH:MM format
}

export interface EstimatorConfig {
  base_minutes: number;
  minutes_per_10_lines: number;
  max_minutes: number;
  random_offset_minutes: number;
}

// === Config Types ===

export interface AppConfig extends WorkConfig, EstimatorConfig {
  // Combined config stored in config table
}

export interface ConfigRow {
  key: string;
  value: string;
}

// === State Types ===

export interface AppState {
  running: boolean;
  last_run: string | null;
  pending_count: number;
  next_scheduled: string | null;
}

// === Log Types ===

export type LogAction = 'push' | 'skip' | 'retry' | 'fail' | 'schedule' | 'reorder';

export interface LogEntry {
  id: number;
  commit_id: number | null;
  action: LogAction;
  message: string | null;
  created_at: string;
}

export interface CreateLogInput {
  commit_id?: number;
  action: LogAction;
  message?: string;
}

// === API Response Types ===

export interface ApiError {
  error: string;
  details?: unknown;
}

export interface ReorderRequest {
  commit_id: number;
  new_order_index: number;
}

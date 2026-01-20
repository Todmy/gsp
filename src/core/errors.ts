/**
 * Custom error classes for GSP
 */

/**
 * Base error class for GSP errors
 */
export class GspError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GspError';
  }
}

/**
 * Git operation errors
 */
export class GitError extends GspError {
  constructor(
    message: string,
    public readonly operation: string,
    public readonly repoPath?: string
  ) {
    super(message);
    this.name = 'GitError';
  }
}

/**
 * Git conflict error during cherry-pick or patch apply
 */
export class GitConflictError extends GitError {
  constructor(
    public readonly commitHash: string,
    public readonly conflictFiles: string[],
    repoPath?: string
  ) {
    super(`Conflict applying commit ${commitHash}`, 'cherry-pick', repoPath);
    this.name = 'GitConflictError';
  }
}

/**
 * Scheduler errors
 */
export class SchedulerError extends GspError {
  constructor(message: string) {
    super(message);
    this.name = 'SchedulerError';
  }
}

/**
 * Order validation errors
 */
export class OrderValidationError extends GspError {
  constructor(
    message: string,
    public readonly commitId: number,
    public readonly reason: string
  ) {
    super(message);
    this.name = 'OrderValidationError';
  }
}

/**
 * Database errors
 */
export class DatabaseError extends GspError {
  constructor(
    message: string,
    public readonly operation: string
  ) {
    super(message);
    this.name = 'DatabaseError';
  }
}

/**
 * Configuration errors
 */
export class ConfigError extends GspError {
  constructor(
    message: string,
    public readonly key?: string
  ) {
    super(message);
    this.name = 'ConfigError';
  }
}

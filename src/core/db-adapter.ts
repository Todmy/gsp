/**
 * Database adapter that works with both Bun (bun:sqlite) and Node.js (better-sqlite3)
 *
 * The APIs are nearly identical, but pragmas work differently.
 * - better-sqlite3: db.pragma('journal_mode = WAL')
 * - bun:sqlite: db.run('PRAGMA journal_mode = WAL')
 */

// Detect runtime - Bun sets this global
const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined';

// Database type that matches both better-sqlite3 and bun:sqlite interfaces
export interface DatabaseInstance {
  exec(sql: string): void;
  prepare<T = unknown>(sql: string): Statement<T>;
  close(): void;
  pragma(pragma: string, options?: { simple?: boolean }): unknown;
}

export interface Statement<T = unknown> {
  run(...params: unknown[]): RunResult;
  get(...params: unknown[]): T | undefined;
  all(...params: unknown[]): T[];
}

export interface RunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

/**
 * Wrapper to normalize API differences between better-sqlite3 and bun:sqlite
 */
class DatabaseWrapper implements DatabaseInstance {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private db: any;
  private runtime: 'bun' | 'node';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(db: any, runtime: 'bun' | 'node') {
    this.db = db;
    this.runtime = runtime;
  }

  exec(sql: string): void {
    if (this.runtime === 'bun') {
      this.db.run(sql);
    } else {
      this.db.exec(sql);
    }
  }

  prepare<T = unknown>(sql: string): Statement<T> {
    if (this.runtime === 'bun') {
      return new BunStatementWrapper(this.db.prepare(sql));
    }
    return this.db.prepare(sql);
  }

  close(): void {
    this.db.close();
  }

  pragma(pragma: string): unknown {
    if (this.runtime === 'bun') {
      // bun:sqlite uses SQL directly for pragmas
      return this.db.run(`PRAGMA ${pragma}`);
    }
    return this.db.pragma(pragma);
  }
}

/**
 * Wrapper for bun:sqlite statements to match better-sqlite3 API
 */
class BunStatementWrapper<T = unknown> implements Statement<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private stmt: any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(stmt: any) {
    this.stmt = stmt;
  }

  run(...params: unknown[]): RunResult {
    this.stmt.run(...params);
    // bun:sqlite doesn't return changes directly from run()
    // For our use case, we don't rely on this return value heavily
    return { changes: 0, lastInsertRowid: 0 };
  }

  get(...params: unknown[]): T | undefined {
    return this.stmt.get(...params);
  }

  all(...params: unknown[]): T[] {
    return this.stmt.all(...params);
  }
}

export function createDatabase(path: string): DatabaseInstance {
  if (isBun) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Database } = require('bun:sqlite');
    const db = new Database(path);
    return new DatabaseWrapper(db, 'bun');
  } else {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Database = require('better-sqlite3');
    const db = new Database(path);
    return new DatabaseWrapper(db, 'node');
  }
}

export { isBun };

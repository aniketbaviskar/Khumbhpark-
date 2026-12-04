import fs from 'fs';
import path from 'path';
import { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { EnvConfig } from './env.ts';

export type SqlParam = string | number | boolean | null | Uint8Array;

export interface DbExecutor {
  readonly client: 'sqlite' | 'mysql';
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  execute(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  forUpdateSuffix(): string;
}

export interface DatabaseClient extends DbExecutor {
  initSchema(): Promise<void>;
  withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}

function normalizeSqlParams(params: SqlParam[] = []): SQLInputValue[] {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SQLInputValue;
  });
}

class SqliteExecutor implements DbExecutor {
  public readonly client = 'sqlite' as const;
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...normalizeSqlParams(params));
    return rows as unknown as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = []
  ): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...normalizeSqlParams(params));
    return (row as unknown as T) || null;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const res = stmt.run(...normalizeSqlParams(params));
    return { changes: Number(res.changes ?? 0) };
  }

  forUpdateSuffix(): string {
    return '';
  }
}

class SqliteDatabase implements DatabaseClient {
  public readonly client = 'sqlite' as const;
  private readonly db: DatabaseSync;
  private readonly executor: SqliteExecutor;
  private txQueue: Promise<unknown> = Promise.resolve();

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.executor = new SqliteExecutor(this.db);
  }

  async initSchema(): Promise<void> {
    const schemaPath = path.resolve(process.cwd(), 'backend', 'src', 'db', 'schema.sqlite.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    this.db.exec(sql);
  }

  query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.executor.query<T>(sql, params);
  }

  queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = []
  ): Promise<T | null> {
    return this.executor.queryOne<T>(sql, params);
  }

  execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    return this.executor.execute(sql, params);
  }

  forUpdateSuffix(): string {
    return '';
  }

  async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(this.executor);
        this.db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          this.db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    };

    const next = this.txQueue.then(run, run);
    this.txQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const row = await this.queryOne<{ ok: number }>('SELECT 1 AS ok');
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class MysqlExecutor implements DbExecutor {
  public readonly client = 'mysql' as const;
  private readonly conn: Pool | PoolConnection;

  constructor(conn: Pool | PoolConnection) {
    this.conn = conn;
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const [rows] = await this.conn.query<RowDataPacket[]>(sql, normalizeSqlParams(params));
    return rows as unknown as T[];
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = []
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] || null;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const [res] = await this.conn.execute(sql, normalizeSqlParams(params));
    const affected = (res as { affectedRows?: number }).affectedRows ?? 0;
    return { changes: affected };
  }

  forUpdateSuffix(): string {
    return ' FOR UPDATE';
  }
}

class MysqlDatabase implements DatabaseClient {
  public readonly client = 'mysql' as const;
  private pool: Pool | null = null;
  private readonly cfg: EnvConfig;

  constructor(cfg: EnvConfig) {
    this.cfg = cfg;
  }

  private async getPool(): Promise<Pool> {
    if (this.pool) return this.pool;
    const mysql = await import('mysql2/promise');
    this.pool = mysql.createPool({
      host: this.cfg.dbHost,
      port: this.cfg.dbPort,
      user: this.cfg.dbUser,
      password: this.cfg.dbPassword,
      database: this.cfg.dbName,
      ssl: this.cfg.dbSsl ? { rejectUnauthorized: true } : undefined,
      waitForConnections: true,
      connectionLimit: 15,
      multipleStatements: true,
    });
    return this.pool;
  }

  async initSchema(): Promise<void> {
    const pool = await this.getPool();
    const schemaPath = path.resolve(process.cwd(), 'backend', 'src', 'db', 'schema.mysql.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(sql);
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const pool = await this.getPool();
    return new MysqlExecutor(pool).query<T>(sql, params);
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    params: SqlParam[] = []
  ): Promise<T | null> {
    const pool = await this.getPool();
    return new MysqlExecutor(pool).queryOne<T>(sql, params);
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const pool = await this.getPool();
    return new MysqlExecutor(pool).execute(sql, params);
  }

  forUpdateSuffix(): string {
    return ' FOR UPDATE';
  }

  async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const pool = await this.getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(new MysqlExecutor(conn));
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const row = await this.queryOne<{ ok: number }>('SELECT 1 AS ok');
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}

export function createDatabaseClient(cfg: EnvConfig): DatabaseClient {
  if (cfg.dbClient === 'mysql') {
    return new MysqlDatabase(cfg);
  }
  return new SqliteDatabase(cfg.dbPath);
}

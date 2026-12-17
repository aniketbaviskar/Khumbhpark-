import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { ClientSession, Db, MongoClient } from 'mongodb';
import { EnvConfig } from './env.ts';
import { logger } from './logger.ts';
import { runMongoMigrations, runSqlMigrations } from '../db/migrations.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.resolve(__dirname, '..', 'db');

export function validateMongoUri(rawUri: string): void {
  const trimmed = rawUri.trim();
  if (!trimmed) {
    throw new Error('MONGODB_URI is required when DB_CLIENT=mongodb.');
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    throw new Error('Remove surrounding quotes from MONGODB_URI in environment settings.');
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(trimmed)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://.');
  }
  if (trimmed.includes('<db_password>')) {
    throw new Error('Replace <db_password> in MONGODB_URI with your actual MongoDB Atlas password.');
  }

  const afterScheme = trimmed.replace(/^mongodb(\+srv)?:\/\//i, '');
  const lastAt = afterScheme.lastIndexOf('@');
  if (lastAt <= 0) {
    throw new Error('MONGODB_URI is missing database credentials (username:password@host).');
  }

  const userInfo = afterScheme.slice(0, lastAt);
  if (/<[^>]+>/.test(userInfo)) {
    throw new Error('Remove angle-bracket placeholder (<...>) from MONGODB_URI credentials.');
  }
  if (/[@/?#\[\]\s]/.test(userInfo)) {
    throw new Error(
      'Unencoded reserved character in MONGODB_URI credentials. URL-encode special password characters (such as @, :, /, ?, #) before saving MONGODB_URI.'
    );
  }
  const firstColon = userInfo.indexOf(':');
  const lastColon = userInfo.lastIndexOf(':');
  if (firstColon <= 0 || firstColon === userInfo.length - 1 || firstColon !== lastColon) {
    throw new Error(
      'MONGODB_URI credentials must be formatted as username:url_encoded_password without unencoded colons.'
    );
  }

  const hostPart = afterScheme.slice(lastAt + 1).split(/[/?]/)[0];
  if (!hostPart || hostPart.includes('<') || hostPart.includes('>')) {
    throw new Error('MONGODB_URI has a missing or invalid MongoDB Atlas host.');
  }
}

export type SqlParam = string | number | boolean | null | Uint8Array;

export interface MongoContext {
  db: Db;
  session?: ClientSession;
}

export interface DbExecutor {
  readonly client: 'sqlite' | 'mysql' | 'mongodb';
  readonly mongo?: MongoContext;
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
    const require = createRequire(import.meta.url);
    const { DatabaseSync: SqliteSync } = require('node:sqlite') as typeof import('node:sqlite');
    this.db = new SqliteSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.executor = new SqliteExecutor(this.db);
  }

  async initSchema(): Promise<void> {
    const schemaPath = path.join(DB_DIR, 'schema.sqlite.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    this.db.exec(sql);
    await runSqlMigrations(this.executor);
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
    const schemaPath = path.join(DB_DIR, 'schema.mysql.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(sql);
    await runSqlMigrations(new MysqlExecutor(pool), this.cfg.dbName);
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

class MongoDatabase implements DatabaseClient {
  public readonly client = 'mongodb' as const;
  private readonly cfg: EnvConfig;
  private mongoClient: MongoClient | null = null;
  private dbInstance: Db | null = null;
  private connectingPromise: Promise<{ client: MongoClient; db: Db }> | null = null;
  private txQueue: Promise<unknown> = Promise.resolve();

  constructor(cfg: EnvConfig) {
    this.cfg = cfg;
  }

  get mongo(): MongoContext {
    if (!this.dbInstance) {
      throw new Error('MongoDB client not initialized. Call initSchema() first.');
    }
    return { db: this.dbInstance };
  }

  private async ensureConnected(): Promise<{ client: MongoClient; db: Db }> {
    if (this.mongoClient && this.dbInstance) {
      return { client: this.mongoClient, db: this.dbInstance };
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }
    validateMongoUri(this.cfg.mongodbUri);

    const client = new MongoClient(this.cfg.mongodbUri.trim(), {
      maxPoolSize: 20,
      minPoolSize: 2,
      maxIdleTimeMS: 60000,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 30000,
      retryWrites: true,
      retryReads: true,
    });

    this.connectingPromise = (async () => {
      try {
        await client.connect();
        this.mongoClient = client;
        this.dbInstance = client.db(this.cfg.mongodbDbName);
        return { client: this.mongoClient, db: this.dbInstance };
      } catch (err) {
        await client.close().catch(() => undefined);
        this.mongoClient = null;
        this.dbInstance = null;
        logger.error('mongodb_connection_failed', {
          dbName: this.cfg.mongodbDbName,
          error: err instanceof Error ? err.message : 'Unknown connection error',
        });
        throw err;
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  async initSchema(): Promise<void> {
    const { db } = await this.ensureConnected();
    await Promise.all([
      db.collection('users').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('users').createIndex({ tenantId: 1, email: 1 }, { unique: true }),
      db.collection('users').createIndex({ tenantId: 1, role: 1, status: 1 }),
      db.collection('visitors').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('visitors').createIndex({ tenantId: 1, userId: 1 }, { unique: true }),
      db.collection('visitors').createIndex({ tenantId: 1, email: 1 }, { unique: true }),
      db.collection('visitors').createIndex({ tenantId: 1, status: 1 }),
      db.collection('areas').createIndex({ tenantId: 1, active: 1 }),
      db.collection('parking_spaces').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db
        .collection('parking_spaces')
        .createIndex({ tenantId: 1, status: 1, available: 1, suspendedByAdmin: 1 }),
      db.collection('parking_spaces').createIndex({ tenantId: 1, area: 1 }),
      db.collection('parking_spaces').createIndex({ tenantId: 1, ownerId: 1 }),
      db.collection('bookings').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('bookings').createIndex({ referenceCode: 1 }, { unique: true }),
      db.collection('bookings').createIndex({ tenantId: 1, idempotencyKey: 1 }, { unique: true }),
      db
        .collection('bookings')
        .createIndex({ tenantId: 1, parkingId: 1, date: 1, status: 1, startTime: 1, endTime: 1 }),
      db.collection('bookings').createIndex({ tenantId: 1, visitorId: 1 }),
      db.collection('bookings').createIndex({ tenantId: 1, status: 1, createdAt: 1 }),
      db.collection('events').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('events').createIndex({ tenantId: 1, title: 1, date: 1 }, { unique: true }),
      db.collection('events').createIndex({ tenantId: 1, status: 1, date: 1 }),
      db.collection('events').createIndex({ tenantId: 1, locationArea: 1 }),
      db.collection('feedback').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('feedback').createIndex({ tenantId: 1, userId: 1, createdAt: -1 }),
      db.collection('feedback').createIndex({ tenantId: 1, status: 1, createdAt: -1 }),
      db.collection('audit_logs').createIndex({ tenantId: 1, timestamp: -1 }),
      db
        .collection('audit_logs')
        .createIndex({ tenantId: 1, targetType: 1, targetId: 1, timestamp: -1 }),
      db.collection('abuse_reports').createIndex({ tenantId: 1, targetType: 1, targetId: 1, status: 1 }),
      db.collection('notifications').createIndex({ tenantId: 1, id: 1 }, { unique: true }),
      db.collection('notifications').createIndex({ tenantId: 1, userId: 1, read: 1, createdAt: -1 }),
      db.collection('login_attempts').createIndex({ attemptKey: 1 }, { unique: true }),
      db.collection('password_reset_tokens').createIndex({ tokenHash: 1 }, { unique: true }),
      db.collection('owner_profiles').createIndex({ tenantId: 1, userId: 1 }, { unique: true }),
      db.collection('owner_profiles').createIndex({ tenantId: 1, kycStatus: 1 }),
      db.collection('parking_documents').createIndex({ tenantId: 1, parkingId: 1, verificationStatus: 1 }),
      db.collection('parking_documents').createIndex({ tenantId: 1, ownerId: 1 }),
      db.collection('payments').createIndex({ tenantId: 1, bookingId: 1, status: 1 }),
      db.collection('payments').createIndex({ providerOrderId: 1 }),
      db.collection('platform_settings').createIndex({ tenantId: 1 }, { unique: true }),
      db.collection('owner_payouts').createIndex({ tenantId: 1, ownerId: 1, status: 1 }),
      db.collection('media_assets').createIndex({ tenantId: 1, publicId: 1 }, { unique: true }),
      db.collection('media_assets').createIndex({ tenantId: 1, status: 1, createdAt: 1 }),
      db.collection('reviews').createIndex({ tenantId: 1, bookingId: 1 }, { unique: true }),
      db.collection('reviews').createIndex({ tenantId: 1, parkingId: 1, createdAt: -1 }),
      db.collection('support_messages').createIndex({ referenceCode: 1 }, { unique: true }),
      db.collection('support_messages').createIndex({ tenantId: 1, status: 1, createdAt: -1 }),
      db.collection('schema_migrations').createIndex({ version: 1 }, { unique: true }),
    ]);
    await runMongoMigrations(db);
  }

  async query<T = Record<string, unknown>>(): Promise<T[]> {
    throw new Error('SQL query() is not supported on MongoDatabase.');
  }

  async queryOne<T = Record<string, unknown>>(): Promise<T | null> {
    throw new Error('SQL queryOne() is not supported on MongoDatabase.');
  }

  async execute(): Promise<{ changes: number }> {
    throw new Error('SQL execute() is not supported on MongoDatabase.');
  }

  forUpdateSuffix(): string {
    return '';
  }

  async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const { client, db } = await this.ensureConnected();
      const session = client.startSession();
      try {
        let output!: T;
        try {
          await session.withTransaction(
            async () => {
              output = await fn(this.createTxExecutor(db, session));
            },
            {
              readConcern: { level: 'snapshot' },
              writeConcern: { w: 'majority' },
            }
          );
          return output;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          // Standalone MongoDB servers do not support multi-document transactions; serialized execution protects concurrency
          if (/Transaction numbers are only allowed on a replica set|replica set/i.test(msg)) {
            return await fn(this.createTxExecutor(db, undefined));
          }
          throw err;
        }
      } finally {
        await session.endSession();
      }
    };

    const next = this.txQueue.then(run, run);
    this.txQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private createTxExecutor(db: Db, session?: ClientSession): DbExecutor {
    return {
      client: 'mongodb',
      mongo: { db, session },
      query: () => {
        throw new Error('SQL query() is not supported on MongoDatabase.');
      },
      queryOne: () => {
        throw new Error('SQL queryOne() is not supported on MongoDatabase.');
      },
      execute: () => {
        throw new Error('SQL execute() is not supported on MongoDatabase.');
      },
      forUpdateSuffix: () => '',
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const { db } = await this.ensureConnected();
      const res = await db.command({ ping: 1 });
      return res?.ok === 1;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    if (this.mongoClient) {
      await this.mongoClient.close();
      this.mongoClient = null;
      this.dbInstance = null;
    }
  }
}

export function createDatabaseClient(cfg: EnvConfig): DatabaseClient {
  if (cfg.dbClient === 'mongodb') {
    return new MongoDatabase(cfg);
  }
  if (cfg.dbClient === 'mysql') {
    return new MysqlDatabase(cfg);
  }
  return new SqliteDatabase(cfg.dbPath);
}

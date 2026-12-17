import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_TENANT_ID } from '../constants/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(REPO_ROOT, '.env'), quiet: true } as dotenv.DotenvConfigOptions);

export interface EnvConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appUrl: string;
  corsOrigins: string[];
  tenantId: string;
  sessionSecret: string;
  sessionIdleTimeoutMs: number;
  dbClient: 'sqlite' | 'mysql' | 'mongodb';
  dbPath: string;
  dbHost: string;
  dbPort: number;
  dbUser: string;
  dbPassword: string;
  dbName: string;
  dbSsl: boolean;
  mongodbUri: string;
  mongodbDbName: string;
  bookingExpiryHours: number;
  emailProvider: 'console' | 'webhook' | 'disabled';
  emailWebhookUrl: string;
  emailApiKey: string;
  cloudinaryCloudName?: string;
  cloudinaryApiKey?: string;
  cloudinaryApiSecret?: string;
  cloudinaryFolderMode?: 'full_public_id' | 'classic_folder';
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
}

function parseNodeEnv(val?: string): EnvConfig['nodeEnv'] {
  if (val === 'production' || val === 'test') return val;
  return 'development';
}

function resolveDbClient(): EnvConfig['dbClient'] {
  if (process.env.DB_CLIENT === 'mongodb') return 'mongodb';
  if (process.env.DB_CLIENT === 'mysql') return 'mysql';
  if (process.env.DB_CLIENT === 'sqlite') return 'sqlite';
  if (process.env.MONGODB_URI) return 'mongodb';
  return 'sqlite';
}

export function loadEnv(): EnvConfig {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const dbClient = resolveDbClient();
  const sessionSecret = process.env.SESSION_SECRET || 'dev-only-insecure-session-secret-change-in-prod';

  if (nodeEnv === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters in production.');
  }

  if (
    nodeEnv === 'production' &&
    dbClient === 'sqlite' &&
    process.env.ALLOW_SQLITE_IN_PROD !== 'true'
  ) {
    throw new Error(
      'SQLite is disabled in production to prevent ephemeral data loss. Configure MONGODB_URI or DB_CLIENT=mysql (or set ALLOW_SQLITE_IN_PROD=true only when a persistent volume is mounted).'
    );
  }

  const rawDbPath = process.env.DB_PATH?.trim();
  const resolvedDbPath = rawDbPath
    ? rawDbPath === ':memory:' || path.isAbsolute(rawDbPath)
      ? rawDbPath
      : path.resolve(REPO_ROOT, rawDbPath)
    : path.resolve(REPO_ROOT, 'backend', 'data', 'kumbhpark.db');

  return {
    nodeEnv,
    port: Number(process.env.PORT || 4000),
    appUrl: process.env.APP_URL || 'http://localhost:3000',
    corsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    tenantId: process.env.TENANT_ID || DEFAULT_TENANT_ID,
    sessionSecret,
    sessionIdleTimeoutMs: Number(process.env.SESSION_IDLE_TIMEOUT_MS || 30 * 60 * 1000),
    dbClient,
    dbPath: resolvedDbPath,
    dbHost: process.env.DB_HOST || '127.0.0.1',
    dbPort: Number(process.env.DB_PORT || 3306),
    dbUser: process.env.DB_USER || 'kumbhpark_app',
    dbPassword: process.env.DB_PASSWORD || '',
    dbName: process.env.DB_NAME || 'kumbhpark',
    dbSsl: process.env.DB_SSL === 'true',
    mongodbUri: (process.env.MONGODB_URI || '').trim(),
    mongodbDbName: (process.env.MONGODB_DB_NAME || 'kumbhpark').trim(),
    bookingExpiryHours: Number(process.env.BOOKING_EXPIRY_HOURS || 24),
    emailProvider:
      process.env.EMAIL_PROVIDER === 'disabled'
        ? 'disabled'
        : process.env.EMAIL_PROVIDER === 'webhook'
        ? 'webhook'
        : 'console',
    emailWebhookUrl: process.env.EMAIL_WEBHOOK_URL || '',
    emailApiKey: process.env.EMAIL_API_KEY || '',
    cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
    cloudinaryFolderMode:
      process.env.CLOUDINARY_FOLDER_MODE === 'classic_folder'
        ? 'classic_folder'
        : 'full_public_id',
    razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  };
}

export const env = loadEnv();

import dotenv from 'dotenv';
import path from 'path';
import { DEFAULT_TENANT_ID } from '../constants/index.ts';

dotenv.config({ quiet: true } as dotenv.DotenvConfigOptions);

export interface EnvConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appUrl: string;
  tenantId: string;
  sessionSecret: string;
  sessionIdleTimeoutMs: number;
  dbClient: 'sqlite' | 'mysql';
  dbPath: string;
  dbHost: string;
  dbPort: number;
  dbUser: string;
  dbPassword: string;
  dbName: string;
  dbSsl: boolean;
  bookingExpiryHours: number;
  emailProvider: 'console' | 'webhook' | 'disabled';
  emailWebhookUrl: string;
  emailApiKey: string;
}

function parseNodeEnv(val?: string): EnvConfig['nodeEnv'] {
  if (val === 'production' || val === 'test') return val;
  return 'development';
}

export function loadEnv(): EnvConfig {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const sessionSecret = process.env.SESSION_SECRET || 'dev-only-insecure-session-secret-change-in-prod';

  if (nodeEnv === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters in production.');
  }

  return {
    nodeEnv,
    port: Number(process.env.PORT || 4000),
    appUrl: process.env.APP_URL || 'http://localhost:3000',
    tenantId: process.env.TENANT_ID || DEFAULT_TENANT_ID,
    sessionSecret,
    sessionIdleTimeoutMs: Number(process.env.SESSION_IDLE_TIMEOUT_MS || 30 * 60 * 1000),
    dbClient: process.env.DB_CLIENT === 'mysql' ? 'mysql' : 'sqlite',
    dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'backend', 'data', 'kumbhpark.db'),
    dbHost: process.env.DB_HOST || '127.0.0.1',
    dbPort: Number(process.env.DB_PORT || 3306),
    dbUser: process.env.DB_USER || 'kumbhpark_app',
    dbPassword: process.env.DB_PASSWORD || '',
    dbName: process.env.DB_NAME || 'kumbhpark',
    dbSsl: process.env.DB_SSL === 'true',
    bookingExpiryHours: Number(process.env.BOOKING_EXPIRY_HOURS || 24),
    emailProvider:
      process.env.EMAIL_PROVIDER === 'disabled'
        ? 'disabled'
        : process.env.EMAIL_PROVIDER === 'webhook'
        ? 'webhook'
        : 'console',
    emailWebhookUrl: process.env.EMAIL_WEBHOOK_URL || '',
    emailApiKey: process.env.EMAIL_API_KEY || '',
  };
}

export const env = loadEnv();

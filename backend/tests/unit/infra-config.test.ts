import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadEnv } from '../../src/config/env.ts';
import { createTestApp } from '../fixtures/testApp.ts';

describe('Unit: Production Infrastructure Guards & Health Check', () => {
  it('blocks SQLite in NODE_ENV=production unless ALLOW_SQLITE_IN_PROD=true', () => {
    const prev = {
      NODE_ENV: process.env.NODE_ENV,
      SESSION_SECRET: process.env.SESSION_SECRET,
      DB_CLIENT: process.env.DB_CLIENT,
      MONGODB_URI: process.env.MONGODB_URI,
      ALLOW_SQLITE_IN_PROD: process.env.ALLOW_SQLITE_IN_PROD,
    };

    try {
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = 'a-very-secure-production-secret-32-chars';
      process.env.DB_CLIENT = 'sqlite';
      process.env.MONGODB_URI = '';
      delete process.env.ALLOW_SQLITE_IN_PROD;

      assert.throws(() => loadEnv(), /SQLite is disabled in production/);

      process.env.DB_CLIENT = 'mysql';
      const mysqlCfg = loadEnv();
      assert.equal(mysqlCfg.dbClient, 'mysql');
    } finally {
      process.env.NODE_ENV = prev.NODE_ENV;
      process.env.SESSION_SECRET = prev.SESSION_SECRET;
      process.env.DB_CLIENT = prev.DB_CLIENT;
      process.env.MONGODB_URI = prev.MONGODB_URI;
      if (prev.ALLOW_SQLITE_IN_PROD === undefined) delete process.env.ALLOW_SQLITE_IN_PROD;
      else process.env.ALLOW_SQLITE_IN_PROD = prev.ALLOW_SQLITE_IN_PROD;
    }
  });

  it('returns status, service, database connectivity, and uptime from /api/v1/health and /health', async () => {
    const ctx = await createTestApp();
    try {
      const res = await ctx.client().json<{
        success: boolean;
        status: string;
        service: string;
        database: { connected: boolean; client: string };
        data: { status: string; db: string; tenantId: string; timestamp: string; uptimeSeconds: number };
      }>('GET', '/api/v1/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.status, 'ok');
      assert.equal(res.body.service, 'kumbhpark-backend');
      assert.equal(res.body.database.connected, true);
      assert.equal(res.body.database.client, 'sqlite');
      assert.equal(res.body.data.status, 'ok');
      assert.equal(res.body.data.db, 'sqlite');
      assert.equal(res.body.data.tenantId, 'nashik-kumbh-2027');
      assert.ok(typeof res.body.data.timestamp === 'string' && res.body.data.timestamp.length > 0);
      assert.ok(typeof res.body.data.uptimeSeconds === 'number' && res.body.data.uptimeSeconds >= 0);

      const rootHealth = await ctx.client().json<{ success: boolean; status: string }>('GET', '/health');
      assert.equal(rootHealth.status, 200);
      assert.equal(rootHealth.body.success, true);
    } finally {
      await ctx.close();
    }
  });

  it('enforces strict production CORS allowlist for https://khumbhpark.vercel.app', async () => {
    const ctx = await createTestApp({
      nodeEnv: 'production',
      appUrl: 'https://khumbhpark.vercel.app',
      corsOrigins: [],
    });
    try {
      const allowedRes = await fetch(`${ctx.baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://khumbhpark.vercel.app' },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(
        allowedRes.headers.get('access-control-allow-origin'),
        'https://khumbhpark.vercel.app'
      );
      assert.equal(allowedRes.headers.get('access-control-allow-credentials'), 'true');

      const blockedPreflight = await fetch(`${ctx.baseUrl}/api/v1/health`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(blockedPreflight.status, 403);
      assert.equal(blockedPreflight.headers.get('access-control-allow-origin'), null);
    } finally {
      await ctx.close();
    }
  });
});

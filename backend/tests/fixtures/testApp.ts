import http from 'http';
import { AddressInfo } from 'net';
import { createApp } from '../../src/app.ts';
import { createDatabaseClient, DatabaseClient } from '../../src/config/database.ts';
import { EnvConfig } from '../../src/config/env.ts';
import { DEFAULT_TENANT_ID } from '../../src/constants/index.ts';
import { seedDatabaseIfEmpty } from '../../src/db/seed.ts';
import { AuditService } from '../../src/services/auditService.ts';
import { NotificationService } from '../../src/services/notificationService.ts';

export interface TestContext {
  baseUrl: string;
  db: DatabaseClient;
  cfg: EnvConfig;
  auditService: AuditService;
  notificationService: NotificationService;
  close: () => Promise<void>;
  client: () => TestClient;
}

export class TestClient {
  private readonly baseUrl: string;
  private cookies = new Map<string, string>();
  public csrfToken = '';

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private captureCookies(res: Response): void {
    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (!val || raw.includes('Max-Age=0')) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  private cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  setCookieRaw(name: string, value: string): void {
    this.cookies.set(name, value);
  }

  async ensureCsrf(): Promise<string> {
    if (this.csrfToken) return this.csrfToken;
    const res = await this.raw('GET', '/api/v1/auth/csrf');
    const body = (await res.json()) as { data?: { csrfToken?: string } };
    this.csrfToken = body.data?.csrfToken || '';
    return this.csrfToken;
  }

  async raw(
    method: string,
    path: string,
    body?: unknown,
    opts?: { skipCsrf?: boolean; headers?: Record<string, string> }
  ): Promise<Response> {
    const headers: Record<string, string> = {
      ...(opts?.headers || {}),
    };
    const cookieStr = this.cookieHeader();
    if (cookieStr) {
      headers['Cookie'] = cookieStr;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !opts?.skipCsrf && this.csrfToken) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.captureCookies(res);
    return res;
  }

  async json<T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
    opts?: { skipCsrf?: boolean; headers?: Record<string, string> }
  ): Promise<{ status: number; body: T; res: Response }> {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !opts?.skipCsrf) {
      await this.ensureCsrf();
    }
    const res = await this.raw(method, path, body, opts);
    const parsed = (await res.json()) as T;
    return { status: res.status, body: parsed, res };
  }

  async login(email: string, password: string): Promise<number> {
    const { status } = await this.json('POST', '/api/v1/auth/login', { email, password });
    return status;
  }
}

export async function createTestApp(
  overrides: Partial<EnvConfig> = {}
): Promise<TestContext> {
  const cfg: EnvConfig = {
    nodeEnv: 'test',
    port: 0,
    appUrl: 'http://localhost:3000',
    corsOrigins: [],
    tenantId: DEFAULT_TENANT_ID,
    sessionSecret: 'test-session-secret-with-at-least-32-characters',
    sessionIdleTimeoutMs: 30 * 60 * 1000,
    dbClient: 'sqlite',
    dbPath: ':memory:',
    dbHost: '127.0.0.1',
    dbPort: 3306,
    dbUser: 'test',
    dbPassword: '',
    dbName: 'kumbhpark_test',
    dbSsl: false,
    mongodbUri: '',
    mongodbDbName: 'kumbhpark_test',
    bookingExpiryHours: 24,
    emailProvider: 'disabled',
    emailWebhookUrl: '',
    emailApiKey: '',
    cloudinaryCloudName: '',
    cloudinaryApiKey: '',
    cloudinaryApiSecret: '',
    cloudinaryFolderMode: 'full_public_id',
    razorpayKeyId: '',
    razorpayKeySecret: '',
    razorpayWebhookSecret: '',
    ...overrides,
  };

  const db = createDatabaseClient(cfg);
  await db.initSchema();
  await seedDatabaseIfEmpty(db, cfg.tenantId);

  const { app, auditService, notificationService } = createApp({ db, cfg });
  const server: http.Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db,
    cfg,
    auditService,
    notificationService,
    client: () => new TestClient(baseUrl),
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await db.close();
    },
  };
}

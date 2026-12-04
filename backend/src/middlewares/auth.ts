import { NextFunction, Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';
import { SESSION_COOKIE_NAME } from '../constants/index.ts';
import { DatabaseClient } from '../config/database.ts';
import { UserRole } from '../models/types.ts';
import { AppError } from '../utils/appError.ts';
import { clearCookie, parseCookies, setCookie } from '../utils/cookies.ts';
import { verifyHmacPayload, signHmacPayload } from '../utils/crypto.ts';

export interface SessionPayload {
  uid: string;
  role: UserRole;
  tenantId: string;
  iat: number;
  lastActivityAt: number;
}

export function issueSessionCookie(
  res: Response,
  cfg: EnvConfig,
  user: { id: string; role: UserRole; tenantId: string },
  lastActivityAt = Date.now()
): void {
  const token = signHmacPayload(
    {
      uid: user.id,
      role: user.role,
      tenantId: user.tenantId,
      iat: Date.now(),
      lastActivityAt,
    } satisfies SessionPayload,
    cfg.sessionSecret
  );

  setCookie(res, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: cfg.nodeEnv === 'production',
    sameSite: 'Lax',
    path: '/',
  });
}

export function createSessionMiddleware(db: DatabaseClient, cfg: EnvConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (!rawToken) {
        next();
        return;
      }

      const payload = verifyHmacPayload<SessionPayload>(rawToken, cfg.sessionSecret);
      if (!payload || !payload.uid || payload.tenantId !== req.tenantId) {
        clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
        next();
        return;
      }

      const now = Date.now();
      if (now - payload.lastActivityAt > cfg.sessionIdleTimeoutMs) {
        clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
        next(new AppError(401, 'Your session expired due to inactivity. Please sign in again.', 'SESSION_EXPIRED'));
        return;
      }

      const userRow = await db.queryOne<{
        id: string;
        name: string;
        role: UserRole;
        status: string;
        tenant_id: string;
      }>(
        'SELECT id, name, role, status, tenant_id FROM users WHERE id = ? AND tenant_id = ?',
        [payload.uid, req.tenantId]
      );

      if (!userRow || userRow.status !== 'active') {
        clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
        if (userRow?.status === 'suspended') {
          next(AppError.forbidden('This account has been suspended by an administrator.', 'ACCOUNT_SUSPENDED'));
          return;
        }
        next();
        return;
      }

      req.actor = {
        id: userRow.id,
        role: userRow.role,
        tenantId: userRow.tenant_id,
        name: userRow.name,
        requestId: req.requestId,
      };

      // Slide idle window when more than 60s has elapsed to avoid unnecessary Set-Cookie churn
      if (now - payload.lastActivityAt > 60_000) {
        issueSessionCookie(res, cfg, {
          id: userRow.id,
          role: userRow.role,
          tenantId: userRow.tenant_id,
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

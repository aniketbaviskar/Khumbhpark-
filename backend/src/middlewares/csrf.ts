import { NextFunction, Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../constants/index.ts';
import { AppError } from '../utils/appError.ts';
import { parseCookies, setCookie } from '../utils/cookies.ts';
import { generateRandomToken, signHmacPayload, verifyHmacPayload } from '../utils/crypto.ts';

interface CsrfPayload {
  nonce: string;
  iat: number;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(res: Response, cfg: EnvConfig): string {
  const token = signHmacPayload(
    { nonce: generateRandomToken(16), iat: Date.now() } satisfies CsrfPayload,
    cfg.sessionSecret
  );
  setCookie(res, CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: cfg.nodeEnv === 'production',
    sameSite: 'Lax',
    path: '/',
  });
  return token;
}

export function createCsrfMiddleware(cfg: EnvConfig) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method) || (req.method === 'POST' && req.path === '/payments/webhook')) {
      next();
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[CSRF_COOKIE_NAME];
    const headerToken = req.header(CSRF_HEADER_NAME);

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      next(AppError.forbidden('Invalid or missing CSRF token.', 'CSRF_INVALID'));
      return;
    }

    const verified = verifyHmacPayload<CsrfPayload>(cookieToken, cfg.sessionSecret);
    if (!verified || !verified.nonce) {
      next(AppError.forbidden('Invalid CSRF token signature.', 'CSRF_INVALID'));
      return;
    }

    next();
  };
}

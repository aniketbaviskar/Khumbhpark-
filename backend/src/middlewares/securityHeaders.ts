import { NextFunction, Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';

const PRODUCTION_VERCEL_ORIGIN = 'https://khumbhpark.vercel.app';

export function createSecurityHeaders(cfg: EnvConfig) {
  const allowedOrigins = new Set<string>(
    [
      PRODUCTION_VERCEL_ORIGIN,
      cfg.appUrl.trim().replace(/\/+$/, ''),
      ...(cfg.corsOrigins || []).map((o) => o.trim().replace(/\/+$/, '')),
    ].filter(Boolean)
  );

  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (cfg.nodeEnv === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const origin = req.header('origin');
    const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
    const isAllowed =
      Boolean(normalizedOrigin) &&
      (cfg.nodeEnv !== 'production' || allowedOrigins.has(normalizedOrigin));

    if (origin && isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, X-CSRF-Token, X-Request-Id, Accept, Authorization'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      if (origin && !isAllowed && cfg.nodeEnv === 'production') {
        res.status(403).json({
          success: false,
          code: 'CORS_ORIGIN_FORBIDDEN',
          message: 'Origin not allowed by CORS policy.',
        });
        return;
      }
      res.status(204).end();
      return;
    }

    next();
  };
}

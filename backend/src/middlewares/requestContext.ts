import { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import { DEFAULT_TENANT_ID } from '../constants/index.ts';
import { logger } from '../config/logger.ts';
import { Actor } from '../models/types.ts';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      tenantId: string;
      actor: Actor;
      clientIp: string;
    }
  }
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && incomingId.length <= 64 ? incomingId : crypto.randomUUID();
  const tenantId = process.env.TENANT_ID || DEFAULT_TENANT_ID;

  req.requestId = requestId;
  req.tenantId = tenantId;
  req.clientIp =
    (req.header('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || req.socket.remoteAddress || 'unknown').slice(
      0,
      64
    );
  req.actor = {
    id: 'anonymous',
    role: 'guest',
    tenantId,
    name: 'Guest',
    requestId,
  };

  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    logger.info('http_request', {
      requestId,
      tenantId,
      userId: req.actor.role === 'guest' ? undefined : req.actor.id,
      role: req.actor.role,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });

  next();
}

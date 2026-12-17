import { NextFunction, Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { AppError } from '../utils/appError.ts';

export function createErrorHandler(cfg: EnvConfig) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof AppError) {
      res.status(err.status).json({
        success: false,
        message: err.message,
        code: err.code,
        ...(err.errors ? { errors: err.errors } : {}),
      });
      return;
    }

    // Express body-parser malformed JSON error
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({
        success: false,
        message: 'Malformed JSON request body.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    // MongoDB duplicate key (E11000) -> 409 Conflict without leaking internal collection/index names
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      Number((err as { code?: unknown }).code) === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'A conflicting record already exists.',
        code: 'CONFLICT',
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Unknown error';
    const isDbOutage =
      /ECONNREFUSED|PROTOCOL_CONNECTION_LOST|SQLITE_BUSY|database is locked|Unable to open|MongoServerSelectionError|MongoNetworkError|MongoNotConnectedError|Topology is closed/i.test(
        message
      );

    logger.error('unhandled_error', {
      requestId: req.requestId,
      tenantId: req.tenantId,
      userId: req.actor?.role === 'guest' ? undefined : req.actor?.id,
      role: req.actor?.role,
      errorMessage: message,
      stack: cfg.nodeEnv === 'production' ? undefined : err instanceof Error ? err.stack : undefined,
    });

    if (isDbOutage) {
      res.status(503).json({
        success: false,
        message: 'Our database is temporarily unavailable. Please retry in a moment.',
        code: 'SERVICE_UNAVAILABLE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: cfg.nodeEnv === 'production' ? 'An unexpected error occurred.' : message,
      code: 'INTERNAL_ERROR',
    });
  };
}

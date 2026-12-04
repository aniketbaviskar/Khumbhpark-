import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError.ts';

interface Bucket {
  timestamps: number[];
}

export function createIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, _res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = req.clientIp || 'unknown';
    const existing = buckets.get(key) || { timestamps: [] };
    const recent = existing.timestamps.filter((t) => now - t < options.windowMs);

    if (recent.length >= options.maxRequests) {
      next(AppError.rateLimited(options.message || 'Too many requests. Please slow down and try again.'));
      return;
    }

    recent.push(now);
    buckets.set(key, { timestamps: recent });
    next();
  };
}

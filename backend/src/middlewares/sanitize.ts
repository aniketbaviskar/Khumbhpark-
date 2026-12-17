import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError.ts';

const DANGEROUS_KEY_CHARS = /[\$\0]/;

function hasUnsafeKey(value: unknown, depth = 0): string | null {
  if (depth > 12 || value === null || typeof value !== 'object') {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = hasUnsafeKey(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return key;
    }
    if (DANGEROUS_KEY_CHARS.test(key) || key.includes('.')) {
      return key;
    }
    const nested = hasUnsafeKey(record[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}

/**
 * Rejects MongoDB operator injection keys (keys starting with '$' or containing '.')
 * and prototype-pollution keys across request body, query, and route params.
 */
export function sanitizeMongoRequest(req: Request, _res: Response, next: NextFunction): void {
  const unsafeBodyKey = hasUnsafeKey(req.body);
  if (unsafeBodyKey) {
    next(AppError.validation('Invalid request payload key.', [{ field: 'body', message: 'Disallowed operator key.' }]));
    return;
  }

  const unsafeQueryKey = hasUnsafeKey(req.query);
  if (unsafeQueryKey) {
    next(AppError.validation('Invalid query parameter.', [{ field: 'query', message: 'Disallowed query key.' }]));
    return;
  }

  const unsafeParamKey = hasUnsafeKey(req.params);
  if (unsafeParamKey) {
    next(AppError.validation('Invalid route parameter.', [{ field: 'params', message: 'Disallowed route key.' }]));
    return;
  }

  next();
}

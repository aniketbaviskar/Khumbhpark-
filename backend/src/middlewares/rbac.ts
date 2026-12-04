import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../models/types.ts';
import { AppError } from '../utils/appError.ts';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (req.actor.role === 'guest') {
    next(AppError.unauthorized('Authentication required.'));
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.actor.role === 'guest') {
      next(AppError.unauthorized('Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.actor.role)) {
      next(AppError.forbidden('You do not have permission to access this resource.'));
      return;
    }
    next();
  };
}

import { Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';
import { SESSION_COOKIE_NAME } from '../constants/index.ts';
import { issueSessionCookie } from '../middlewares/auth.ts';
import { issueCsrfToken } from '../middlewares/csrf.ts';
import { UserRole } from '../models/types.ts';
import { AuthService } from '../services/authService.ts';
import { AppError } from '../utils/appError.ts';
import { clearCookie } from '../utils/cookies.ts';
import {
  isValidEmail,
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegisterInput,
} from '../validators/schemas.ts';

export function createAuthController(authService: AuthService, cfg: EnvConfig) {
  return {
    getCsrf: async (_req: Request, res: Response): Promise<void> => {
      const csrfToken = issueCsrfToken(res, cfg);
      res.status(200).json({ success: true, data: { csrfToken } });
    },

    register: async (req: Request, res: Response): Promise<void> => {
      const input = validateRegisterInput((req.body || {}) as Record<string, unknown>);
      const user = await authService.register(req.actor, input);
      issueSessionCookie(res, cfg, {
        id: user.id,
        role: user.role,
        tenantId: user.tenantId,
        sessionVersion: user.sessionVersion ?? 1,
      });
      res.status(201).json({
        success: true,
        message: 'Account created successfully.',
        data: { user },
      });
    },

    login: async (req: Request, res: Response): Promise<void> => {
      const input = validateLoginInput((req.body || {}) as Record<string, unknown>);
      const user = await authService.login(req.actor, req.clientIp, input);
      issueSessionCookie(res, cfg, {
        id: user.id,
        role: user.role,
        tenantId: user.tenantId,
        sessionVersion: user.sessionVersion ?? 1,
      });
      res.status(200).json({
        success: true,
        message: 'Signed in.',
        data: { user },
      });
    },

    demoLogin: async (req: Request, res: Response): Promise<void> => {
      const role = req.body?.role as UserRole;
      if (role !== 'visitor' && role !== 'owner' && role !== 'admin') {
        throw AppError.validation('Role must be visitor, owner, or admin.');
      }
      const user = await authService.demoLogin(req.actor, role);
      issueSessionCookie(res, cfg, {
        id: user.id,
        role: user.role,
        tenantId: user.tenantId,
        sessionVersion: user.sessionVersion ?? 1,
      });
      res.status(200).json({
        success: true,
        message: `Signed in as demo ${role}.`,
        data: { user },
      });
    },

    logout: async (req: Request, res: Response): Promise<void> => {
      await authService.logout(req.actor);
      clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
      res.status(200).json({ success: true, message: 'Signed out.' });
    },

    logoutAll: async (req: Request, res: Response): Promise<void> => {
      await authService.logoutAll(req.actor);
      clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
      res.status(200).json({ success: true, message: 'Signed out from all sessions.' });
    },

    me: async (req: Request, res: Response): Promise<void> => {
      const user = await authService.getMe(req.actor);
      res.status(200).json({ success: true, data: { user } });
    },

    requestPasswordReset: async (req: Request, res: Response): Promise<void> => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      if (!isValidEmail(email)) {
        throw AppError.validation('Please enter a valid email address.');
      }
      const testToken = await authService.requestPasswordReset(req.actor, email);
      res.status(200).json({
        success: true,
        message: 'If an account matches that email, a time-limited password reset link has been queued.',
        ...(testToken ? { data: { resetToken: testToken } } : {}),
      });
    },

    confirmPasswordReset: async (req: Request, res: Response): Promise<void> => {
      const token = typeof req.body?.token === 'string' ? req.body.token : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      await authService.confirmPasswordReset(req.actor, token, newPassword);
      res.status(200).json({
        success: true,
        message: 'Password has been reset. You may now sign in.',
      });
    },

    updateProfile: async (req: Request, res: Response): Promise<void> => {
      const input = validateProfileUpdateInput((req.body || {}) as Record<string, unknown>);
      const user = await authService.updateProfile(req.actor, input);
      res.status(200).json({
        success: true,
        message: 'Profile updated.',
        data: { user },
      });
    },

    deleteAccount: async (req: Request, res: Response): Promise<void> => {
      await authService.requestAccountDeletion(req.actor);
      clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
      res.status(200).json({
        success: true,
        message: 'Your account has been anonymised and removed.',
      });
    },
  };
}

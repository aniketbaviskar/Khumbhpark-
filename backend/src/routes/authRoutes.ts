import { Router } from 'express';
import { createAuthController } from '../controllers/authController.ts';
import { requireAuth } from '../middlewares/rbac.ts';
import { createIpRateLimiter } from '../middlewares/rateLimit.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createAuthRoutes(
  controller: ReturnType<typeof createAuthController>,
  isTestEnv: boolean
): Router {
  const router = Router();
  const authBurstLimiter = createIpRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: isTestEnv ? 500 : 30,
    message: 'Too many authentication requests from this IP. Please try again later.',
  });

  router.get('/auth/csrf', asyncHandler(controller.getCsrf));
  router.get('/auth/me', asyncHandler(controller.me));
  router.post('/auth/register', authBurstLimiter, asyncHandler(controller.register));
  router.post('/auth/login', asyncHandler(controller.login));
  router.post('/auth/demo-login', asyncHandler(controller.demoLogin));
  router.post('/auth/logout', requireAuth, asyncHandler(controller.logout));
  router.post('/auth/logout-all', requireAuth, asyncHandler(controller.logoutAll));
  router.post(
    '/auth/password-reset/request',
    authBurstLimiter,
    asyncHandler(controller.requestPasswordReset)
  );
  router.post('/auth/password-reset/confirm', asyncHandler(controller.confirmPasswordReset));

  router.patch('/users/me', requireAuth, asyncHandler(controller.updateProfile));
  router.delete('/users/me', requireAuth, asyncHandler(controller.deleteAccount));

  return router;
}

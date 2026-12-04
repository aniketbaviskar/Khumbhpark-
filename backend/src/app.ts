import express, { Express } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseClient } from './config/database.ts';
import { EnvConfig } from './config/env.ts';
import { createAdminController } from './controllers/adminController.ts';
import { createAuthController } from './controllers/authController.ts';
import { createBookingController } from './controllers/bookingController.ts';
import { createHealthController } from './controllers/healthController.ts';
import { createListingController } from './controllers/listingController.ts';
import { createNotificationController } from './controllers/notificationController.ts';
import { createReportController } from './controllers/reportController.ts';
import { createSearchController } from './controllers/searchController.ts';
import { EmailQueue } from './integrations/emailQueue.ts';
import { createSessionMiddleware } from './middlewares/auth.ts';
import { createCsrfMiddleware } from './middlewares/csrf.ts';
import { createErrorHandler } from './middlewares/errorHandler.ts';
import { createIpRateLimiter } from './middlewares/rateLimit.ts';
import { requestContext } from './middlewares/requestContext.ts';
import { createSecurityHeaders } from './middlewares/securityHeaders.ts';
import { createAdminRoutes } from './routes/adminRoutes.ts';
import { createAuthRoutes } from './routes/authRoutes.ts';
import { createBookingRoutes } from './routes/bookingRoutes.ts';
import { createListingRoutes } from './routes/listingRoutes.ts';
import { createNotificationRoutes } from './routes/notificationRoutes.ts';
import { createReportRoutes } from './routes/reportRoutes.ts';
import { createSearchRoutes } from './routes/searchRoutes.ts';
import { AdminService } from './services/adminService.ts';
import { AuditService } from './services/auditService.ts';
import { AuthService } from './services/authService.ts';
import { BookingService } from './services/bookingService.ts';
import { ListingService } from './services/listingService.ts';
import { NotificationService } from './services/notificationService.ts';
import { ReportService } from './services/reportService.ts';
import { SearchService } from './services/searchService.ts';
import { AppError } from './utils/appError.ts';
import { asyncHandler } from './utils/asyncHandler.ts';

export interface AppDependencies {
  db: DatabaseClient;
  cfg: EnvConfig;
}

export interface AppInstance {
  app: Express;
  auditService: AuditService;
  notificationService: NotificationService;
}

export function createApp({ db, cfg }: AppDependencies): AppInstance {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // 1-2. Security headers & Request Context
  app.use(createSecurityHeaders(cfg));
  app.use(requestContext);
  app.use(express.json({ limit: '8mb' }));

  // 3. General API burst rate limiter
  const apiRateLimiter = createIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: cfg.nodeEnv === 'test' ? 2000 : 240,
  });

  // Services
  const emailQueue = new EmailQueue(cfg);
  const auditService = new AuditService(db);
  const notificationService = new NotificationService(db, emailQueue);
  const authService = new AuthService(db, cfg, auditService, notificationService);
  const searchService = new SearchService(db);
  const listingService = new ListingService(db, auditService, notificationService);
  const bookingService = new BookingService(db, auditService, notificationService);
  const adminService = new AdminService(db, auditService, notificationService);
  const reportService = new ReportService(db, auditService);

  // Controllers
  const healthController = createHealthController(db);
  const authController = createAuthController(authService, cfg);
  const searchController = createSearchController(searchService);
  const listingController = createListingController(listingService);
  const bookingController = createBookingController(bookingService);
  const adminController = createAdminController(adminService, auditService, reportService);
  const notificationController = createNotificationController(notificationService);
  const reportController = createReportController(reportService);

  // API v1 Router
  const api = express.Router();
  api.use(apiRateLimiter);
  api.get('/health', asyncHandler(healthController.check));
  api.use(createSessionMiddleware(db, cfg));
  api.use(createCsrfMiddleware(cfg));

  api.use(createAuthRoutes(authController, cfg.nodeEnv === 'test'));
  api.use(createSearchRoutes(searchController));
  api.use(createListingRoutes(listingController));
  api.use(createBookingRoutes(bookingController));
  api.use(createAdminRoutes(adminController));
  api.use(createNotificationRoutes(notificationController));
  api.use(createReportRoutes(reportController));

  api.use((_req, _res, next) => {
    next(AppError.notFound('API endpoint not found.'));
  });

  app.use('/api/v1', api);

  // Serve built frontend in production when dist/ exists
  if (cfg.nodeEnv === 'production') {
    const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { maxAge: '1d' }));
      app.get(/^(?!\/api\/).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(createErrorHandler(cfg));

  return { app, auditService, notificationService };
}

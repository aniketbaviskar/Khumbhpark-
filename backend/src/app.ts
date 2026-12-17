import express, { Express } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseClient } from './config/database.ts';
import { EnvConfig } from './config/env.ts';
import { createAdminController } from './controllers/adminController.ts';
import { createAuthController } from './controllers/authController.ts';
import { createBookingController } from './controllers/bookingController.ts';
import { createHealthController, DbInitStatus } from './controllers/healthController.ts';
import { createListingController } from './controllers/listingController.ts';
import { createNotificationController } from './controllers/notificationController.ts';
import { createPaymentController } from './controllers/paymentController.ts';
import { createReportController } from './controllers/reportController.ts';
import { createSearchController } from './controllers/searchController.ts';
import { createSupportController } from './controllers/supportController.ts';
import { createVisitorController } from './controllers/visitorController.ts';
import { createEventController } from './controllers/eventController.ts';
import { createFeedbackController } from './controllers/feedbackController.ts';
import { EmailQueue } from './integrations/emailQueue.ts';
import { createSessionMiddleware } from './middlewares/auth.ts';
import { createCsrfMiddleware } from './middlewares/csrf.ts';
import { createErrorHandler } from './middlewares/errorHandler.ts';
import { createIpRateLimiter } from './middlewares/rateLimit.ts';
import { requestContext } from './middlewares/requestContext.ts';
import { sanitizeMongoRequest } from './middlewares/sanitize.ts';
import { createSecurityHeaders } from './middlewares/securityHeaders.ts';
import { createAdminRoutes } from './routes/adminRoutes.ts';
import { createAuthRoutes } from './routes/authRoutes.ts';
import { createBookingRoutes } from './routes/bookingRoutes.ts';
import { createListingRoutes } from './routes/listingRoutes.ts';
import { createNotificationRoutes } from './routes/notificationRoutes.ts';
import { createPaymentRoutes } from './routes/paymentRoutes.ts';
import { createReportRoutes } from './routes/reportRoutes.ts';
import { createSearchRoutes } from './routes/searchRoutes.ts';
import { createSupportRoutes } from './routes/supportRoutes.ts';
import { createVisitorRoutes } from './routes/visitorRoutes.ts';
import { createEventRoutes } from './routes/eventRoutes.ts';
import { createFeedbackRoutes } from './routes/feedbackRoutes.ts';
import { AdminService } from './services/adminService.ts';
import { AuditService } from './services/auditService.ts';
import { AuthService } from './services/authService.ts';
import { BookingService } from './services/bookingService.ts';
import { EventService } from './services/eventService.ts';
import { FeedbackService } from './services/feedbackService.ts';
import { ListingService } from './services/listingService.ts';
import { MediaService } from './services/mediaService.ts';
import { NotificationService } from './services/notificationService.ts';
import { PaymentService } from './services/paymentService.ts';
import { ReportService } from './services/reportService.ts';
import { ReviewService } from './services/reviewService.ts';
import { SearchService } from './services/searchService.ts';
import { SupportService } from './services/supportService.ts';
import { VisitorService } from './services/visitorService.ts';
import { AppError } from './utils/appError.ts';
import { asyncHandler } from './utils/asyncHandler.ts';

export interface AppDependencies {
  db: DatabaseClient;
  cfg: EnvConfig;
  getDbStatus?: () => DbInitStatus;
}

export interface AppInstance {
  app: Express;
  auditService: AuditService;
  notificationService: NotificationService;
}

export function createApp({ db, cfg, getDbStatus }: AppDependencies): AppInstance {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // 1-2. Security headers & Request Context
  app.use(createSecurityHeaders(cfg));
  app.use(requestContext);
  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        if ((req as express.Request).originalUrl?.includes('/payments/webhook')) {
          (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
        }
      },
    })
  );
  app.use(sanitizeMongoRequest);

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
  const mediaService = new MediaService(db, cfg);
  const listingService = new ListingService(db, auditService, notificationService, mediaService);
  const bookingService = new BookingService(db, auditService, notificationService);
  const adminService = new AdminService(db, auditService, notificationService);
  const reportService = new ReportService(db, auditService);
  const paymentService = new PaymentService(db, cfg, auditService, notificationService);
  const reviewService = new ReviewService(db, auditService);
  const supportService = new SupportService(db, auditService);
  const visitorService = new VisitorService(db, auditService);
  const eventService = new EventService(db, auditService);
  const feedbackService = new FeedbackService(db, auditService);

  // Controllers
  const healthController = createHealthController(db, getDbStatus);
  const authController = createAuthController(authService, cfg);
  const searchController = createSearchController(searchService);
  const listingController = createListingController(listingService, mediaService, cfg);
  const bookingController = createBookingController(bookingService);
  const adminController = createAdminController(
    adminService,
    auditService,
    reportService,
    supportService
  );
  const notificationController = createNotificationController(notificationService);
  const reportController = createReportController(reportService);
  const paymentController = createPaymentController(paymentService);
  const supportController = createSupportController(supportService, reviewService);
  const visitorController = createVisitorController(visitorService, cfg);
  const eventController = createEventController(eventService);
  const feedbackController = createFeedbackController(feedbackService);

  // Root & legacy health aliases for Render / uptime probes
  app.get('/health', asyncHandler(healthController.check));
  app.get('/api/health', asyncHandler(healthController.check));

  // API v1 Router (health probe mounted before rate limiter so Render probes never receive 429)
  const api = express.Router();
  api.get('/health', asyncHandler(healthController.check));
  api.use(apiRateLimiter);
  api.use(createSessionMiddleware(db, cfg));
  api.use(createCsrfMiddleware(cfg));

  api.use(createAuthRoutes(authController, cfg.nodeEnv === 'test'));
  api.use(createSearchRoutes(searchController));
  api.use(createListingRoutes(listingController));
  api.use(createBookingRoutes(bookingController));
  api.use(createAdminRoutes(adminController));
  api.use(createNotificationRoutes(notificationController));
  api.use(createReportRoutes(reportController));
  api.use(createPaymentRoutes(paymentController));
  api.use(createSupportRoutes(supportController));
  api.use(createVisitorRoutes(visitorController));
  api.use(createEventRoutes(eventController));
  api.use(createFeedbackRoutes(feedbackController));

  api.use((_req, _res, next) => {
    next(AppError.notFound('API endpoint not found.'));
  });

  app.use('/api/v1', api);

  // Serve built frontend in production when dist/ exists, otherwise expose JSON service banner
  if (cfg.nodeEnv === 'production') {
    const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { maxAge: '1d' }));
      app.get(/^(?!\/api\/).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('/', (_req, res) => {
        res.status(200).json({
          success: true,
          service: 'kumbhpark-backend',
          health: '/api/v1/health',
        });
      });
    }
  }

  app.use(createErrorHandler(cfg));

  return { app, auditService, notificationService };
}

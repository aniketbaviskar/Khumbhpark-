import { DatabaseClient } from '../config/database.ts';
import { EnvConfig } from '../config/env.ts';
import {
  LOGIN_LOCK_MS,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
} from '../constants/index.ts';
import { Actor, UserDTO, UserRole } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { toUserDTO, userRepository } from '../repositories/userRepository.ts';
import { visitorRepository } from '../repositories/visitorRepository.ts';
import { AppError } from '../utils/appError.ts';
import {
  generateId,
  generateRandomToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';

export class AuthService {
  private readonly db: DatabaseClient;
  private readonly cfg: EnvConfig;
  private readonly auditService: AuditService;
  private readonly notificationService: NotificationService;

  constructor(
    db: DatabaseClient,
    cfg: EnvConfig,
    auditService: AuditService,
    notificationService: NotificationService
  ) {
    this.db = db;
    this.cfg = cfg;
    this.auditService = auditService;
    this.notificationService = notificationService;
  }

  async register(
    actor: Actor,
    input: {
      name: string;
      email: string;
      phone: string;
      password: string;
      role: 'visitor' | 'owner';
    }
  ): Promise<UserDTO> {
    const email = input.email.trim().toLowerCase();

    return this.db.withTransaction(async (tx) => {
      const existing = await userRepository.findByEmail(tx, actor.tenantId, email);
      if (existing) {
        throw AppError.conflict('This email is already registered.', 'EMAIL_EXISTS');
      }

      const nowIso = new Date().toISOString();
      const newUser = {
        id: generateId('user'),
        tenantId: actor.tenantId,
        name: input.name,
        email,
        phone: input.phone,
        passwordHash: hashPassword(input.password),
        role: input.role,
        status: 'active' as const,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await userRepository.create(tx, newUser);
      if (newUser.role === 'visitor') {
        await visitorRepository.upsertFromUser(tx, {
          id: generateId('vis'),
          tenantId: newUser.tenantId,
          userId: newUser.id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          preferredLanguage: 'en',
          status: 'active',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      const createdActor: Actor = {
        id: newUser.id,
        role: newUser.role,
        tenantId: newUser.tenantId,
        name: newUser.name,
        requestId: actor.requestId,
      };

      await this.auditService.record(tx, createdActor, {
        action: 'user.registered',
        targetType: 'user',
        targetId: newUser.id,
        targetLabel: `${newUser.name} (${newUser.role})`,
      });

      return toUserDTO(newUser);
    });
  }

  async login(
    actor: Actor,
    clientIp: string,
    input: { email: string; password: string }
  ): Promise<UserDTO> {
    const email = input.email.trim().toLowerCase();
    const now = Date.now();
    const emailKey = `email:${actor.tenantId}:${email}`;
    const ipKey = `ip:${actor.tenantId}:${clientIp}`;

    const emailRecord = await userRepository.getLoginAttempt(this.db, emailKey);
    const ipRecord = await userRepository.getLoginAttempt(this.db, ipKey);

    const activeLock = Math.max(emailRecord.lockedUntil ?? 0, ipRecord.lockedUntil ?? 0);
    if (activeLock > now) {
      const minsLeft = Math.max(1, Math.ceil((activeLock - now) / 60000));
      throw AppError.rateLimited(
        `Too many failed login attempts. Try again in ${minsLeft} minute(s).`
      );
    }

    const user = await userRepository.findByEmail(this.db, actor.tenantId, email);
    const valid = user ? verifyPassword(input.password, user.passwordHash) : false;

    if (!user || !valid) {
      const nextEmailFailures = [
        ...emailRecord.failures.filter((t) => now - t < LOGIN_WINDOW_MS),
        now,
      ];
      const nextIpFailures = [
        ...ipRecord.failures.filter((t) => now - t < LOGIN_WINDOW_MS),
        now,
      ];
      const emailLocked = nextEmailFailures.length >= LOGIN_MAX_FAILURES ? now + LOGIN_LOCK_MS : undefined;
      const ipLocked = nextIpFailures.length >= LOGIN_MAX_FAILURES * 3 ? now + LOGIN_LOCK_MS : undefined;

      await userRepository.saveLoginAttempt(this.db, emailKey, nextEmailFailures, emailLocked);
      await userRepository.saveLoginAttempt(this.db, ipKey, nextIpFailures, ipLocked);

      if (emailLocked || ipLocked) {
        await this.auditService.record(this.db, {
          ...actor,
          id: user?.id || 'anonymous',
          name: email,
          role: 'guest',
        }, {
          action: 'auth.rate_limited',
          targetType: 'user',
          targetId: user?.id || email,
          targetLabel: email,
          reason: 'Exceeded failed login attempt threshold; locked for 15 minutes.',
        });

        throw AppError.rateLimited(
          'Too many failed attempts. Account login locked for 15 minutes.'
        );
      }

      throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (user.status === 'suspended') {
      throw AppError.forbidden(
        'This account has been suspended by an administrator. Contact support@kumbhpark.in.',
        'ACCOUNT_SUSPENDED'
      );
    }

    await userRepository.saveLoginAttempt(this.db, emailKey, [], undefined);
    await userRepository.saveLoginAttempt(this.db, ipKey, [], undefined);
    await userRepository.recordLastLogin(this.db, user.tenantId, user.id);

    await this.auditService.record(this.db, {
      id: user.id,
      role: user.role,
      tenantId: user.tenantId,
      name: user.name,
      requestId: actor.requestId,
    }, {
      action: 'auth.login_success',
      targetType: 'user',
      targetId: user.id,
      targetLabel: user.name,
    });

    return toUserDTO(user);
  }

  async demoLogin(actor: Actor, role: UserRole): Promise<UserDTO> {
    if (this.cfg.nodeEnv === 'production') {
      throw AppError.notFound('Endpoint not available.');
    }
    const user = await userRepository.findFirstActiveByRole(this.db, actor.tenantId, role);
    if (!user) {
      throw AppError.notFound(`No active ${role} user found.`);
    }
    return toUserDTO(user);
  }

  async logout(actor: Actor): Promise<void> {
    if (actor.role === 'guest') return;
    await this.auditService.record(this.db, actor, {
      action: 'auth.logout',
      targetType: 'user',
      targetId: actor.id,
      targetLabel: actor.name,
    });
  }

  async logoutAll(actor: Actor): Promise<void> {
    if (actor.role === 'guest') return;
    await userRepository.incrementSessionVersion(this.db, actor.tenantId, actor.id);
    await this.auditService.record(this.db, actor, {
      action: 'auth.logout_all',
      targetType: 'user',
      targetId: actor.id,
      targetLabel: actor.name,
    });
  }

  async getMe(actor: Actor): Promise<UserDTO | null> {
    if (actor.role === 'guest') return null;
    const user = await userRepository.findById(this.db, actor.tenantId, actor.id);
    if (!user || user.status !== 'active') return null;
    return toUserDTO(user);
  }

  async updateProfile(
    actor: Actor,
    input: { name: string; phone: string; defaultVehicleNumber?: string; preferredLanguage?: 'en' | 'mr' | 'hi' }
  ): Promise<UserDTO> {
    const updated = await userRepository.updateProfile(this.db, actor, input);
    if (!updated) {
      throw AppError.notFound('User account not found.');
    }
    if (updated.role === 'visitor') {
      const existingVisitor = await visitorRepository.findByUserId(this.db, actor.tenantId, updated.id);
      if (existingVisitor) {
        await visitorRepository.updateProfileByUserId(this.db, actor.tenantId, updated.id, input);
      } else {
        const nowIso = new Date().toISOString();
        await visitorRepository.upsertFromUser(this.db, {
          id: generateId('vis'),
          tenantId: updated.tenantId,
          userId: updated.id,
          name: updated.name,
          email: updated.email,
          phone: updated.phone,
          defaultVehicleNumber: updated.defaultVehicleNumber,
          preferredLanguage: updated.preferredLanguage ?? 'en',
          status: updated.status,
          createdAt: updated.createdAt,
          updatedAt: nowIso,
        });
      }
    }
    return toUserDTO(updated);
  }

  async requestAccountDeletion(actor: Actor): Promise<void> {
    const hasActiveAccepted = await bookingRepository.hasActiveFutureAcceptedForActor(
      this.db,
      actor
    );
    if (hasActiveAccepted) {
      throw AppError.conflict(
        'Account deletion is blocked while you have active accepted future bookings. Cancel or complete them first.'
      );
    }

    await this.db.withTransaction(async (tx) => {
      const current = await userRepository.findById(tx, actor.tenantId, actor.id);
      if (!current || current.status === 'deleted') {
        throw AppError.notFound('User account not found.');
      }

      await userRepository.anonymizeSelf(tx, actor);
      if (current.role === 'visitor') {
        await visitorRepository.anonymizeByUserId(tx, actor.tenantId, actor.id);
      }
      await listingRepository.softRemoveAllByOwner(tx, actor.tenantId, actor.id);
      await this.auditService.record(tx, actor, {
        action: 'user.deleted',
        targetType: 'user',
        targetId: actor.id,
        targetLabel: current.email,
        reason: 'User-requested account deletion.',
      });
    });
  }

  async requestPasswordReset(actor: Actor, email: string): Promise<string | undefined> {
    const user = await userRepository.findByEmail(this.db, actor.tenantId, email);
    if (!user || user.status !== 'active') {
      // FR-AUTH-08: identical public response regardless of whether email exists
      return undefined;
    }

    const rawToken = generateRandomToken(24);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = Date.now() + 30 * 60 * 1000;

    await userRepository.createResetToken(this.db, actor.tenantId, tokenHash, user.id, expiresAt);

    this.notificationService.enqueueEmail({
      eventType: 'PasswordResetRequested',
      recipientUserId: user.id,
      subject: 'KumbhPark password reset request',
      summary: 'A time-limited password reset link was requested for your account.',
      requestId: actor.requestId,
    });

    return this.cfg.nodeEnv === 'test' ? rawToken : undefined;
  }

  async confirmPasswordReset(
    actor: Actor,
    rawToken: string,
    newPassword: string
  ): Promise<void> {
    if (!rawToken || newPassword.length < 8 || newPassword.length > 128) {
      throw AppError.validation('Valid token and password (min 8 chars) are required.');
    }

    const tokenHash = sha256Hex(rawToken);
    const record = await userRepository.findValidResetToken(this.db, actor.tenantId, tokenHash);
    if (!record || record.usedAt !== null || record.expiresAt < Date.now()) {
      throw AppError.badRequest('Password reset link is invalid or has expired.', 'RESET_TOKEN_INVALID');
    }

    await this.db.withTransaction(async (tx) => {
      await userRepository.updatePasswordHash(
        tx,
        actor.tenantId,
        record.userId,
        hashPassword(newPassword)
      );
      await userRepository.incrementSessionVersion(tx, actor.tenantId, record.userId);
      await userRepository.markResetTokenUsed(tx, tokenHash);
      await this.auditService.record(tx, {
        ...actor,
        id: record.userId,
      }, {
        action: 'auth.password_reset',
        targetType: 'user',
        targetId: record.userId,
        targetLabel: record.userId,
      });
    });
  }
}

import { DbExecutor } from '../config/database.ts';
import { Actor, User, UserDTO, UserRole, UserStatus } from '../models/types.ts';

interface UserRow {
  id: string;
  tenant_id: string;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  default_vehicle_number: string | null;
  preferred_language?: 'en' | 'mr' | 'hi';
  session_version?: number;
  last_login_at?: string | null;
  created_at: string;
}

interface LoginAttemptDoc {
  attemptKey: string;
  failures: number[];
  lockedUntil?: number;
}

interface ResetTokenDoc {
  tokenHash: string;
  tenantId: string;
  userId: string;
  expiresAt: number;
  usedAt: number | null;
}

function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    passwordHash: row.password_hash,
    role: row.role,
    status: row.status,
    defaultVehicleNumber: row.default_vehicle_number ?? undefined,
    preferredLanguage: row.preferred_language ?? 'en',
    sessionVersion: row.session_version ?? 1,
    lastLoginAt: row.last_login_at ?? undefined,
    createdAt: row.created_at,
  };
}

export function toUserDTO(user: User): UserDTO {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}

export const userRepository = {
  async findById(db: DbExecutor, tenantId: string, id: string): Promise<User | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<User>('users')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }

    const row = await db.queryOne<UserRow>(
      'SELECT * FROM users WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapUserRow(row) : null;
  },

  async findByEmail(db: DbExecutor, tenantId: string, email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<User>('users')
        .findOne(
          { tenantId, email: normalized, status: { $ne: 'deleted' } },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<UserRow>(
      "SELECT * FROM users WHERE tenant_id = ? AND LOWER(email) = LOWER(?) AND status != 'deleted'",
      [tenantId, email.trim()]
    );
    return row ? mapUserRow(row) : null;
  },

  async findFirstActiveByRole(
    db: DbExecutor,
    tenantId: string,
    role: UserRole
  ): Promise<User | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<User>('users')
        .findOne(
          { tenantId, role, status: 'active' },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<UserRow>(
      "SELECT * FROM users WHERE tenant_id = ? AND role = ? AND status = 'active' LIMIT 1",
      [tenantId, role]
    );
    return row ? mapUserRow(row) : null;
  },

  async create(db: DbExecutor, user: User): Promise<User> {
    const nowIso = user.createdAt || new Date().toISOString();
    const record: User = {
      ...user,
      email: user.email.toLowerCase(),
      createdAt: nowIso,
      updatedAt: user.updatedAt ?? nowIso,
    };
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .insertOne(record, { session: db.mongo.session });
      return record;
    }

    await db.execute(
      `INSERT INTO users (
        id, tenant_id, name, email, phone, password_hash, role, status, default_vehicle_number, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        user.tenantId,
        user.name,
        user.email.toLowerCase(),
        user.phone,
        user.passwordHash,
        user.role,
        user.status,
        user.defaultVehicleNumber ?? null,
        user.createdAt,
      ]
    );
    return user;
  },

  async updateProfile(
    db: DbExecutor,
    actor: Actor,
    input: { name: string; phone: string; defaultVehicleNumber?: string; preferredLanguage?: 'en' | 'mr' | 'hi' }
  ): Promise<User | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const setPayload: Partial<User> = {
        name: input.name,
        phone: input.phone,
        updatedAt: new Date().toISOString(),
      };
      if (input.defaultVehicleNumber !== undefined) {
        setPayload.defaultVehicleNumber = input.defaultVehicleNumber;
      }
      if (input.preferredLanguage !== undefined) {
        setPayload.preferredLanguage = input.preferredLanguage;
      }
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId: actor.tenantId, id: actor.id, status: { $ne: 'deleted' } },
          { $set: setPayload },
          { session: db.mongo.session }
        );
      return this.findById(db, actor.tenantId, actor.id);
    }

    await db.execute(
      `UPDATE users
       SET name = ?,
           phone = ?,
           default_vehicle_number = COALESCE(?, default_vehicle_number),
           preferred_language = COALESCE(?, preferred_language)
       WHERE tenant_id = ? AND id = ? AND status != 'deleted'`,
      [
        input.name,
        input.phone,
        input.defaultVehicleNumber ?? null,
        input.preferredLanguage ?? null,
        actor.tenantId,
        actor.id,
      ]
    );
    return this.findById(db, actor.tenantId, actor.id);
  },

  async recordLastLogin(db: DbExecutor, tenantId: string, userId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId, id: userId },
          { $set: { lastLoginAt: nowIso } },
          { session: db.mongo.session }
        );
      return;
    }
    await db.execute('UPDATE users SET last_login_at = ? WHERE tenant_id = ? AND id = ?', [
      nowIso,
      tenantId,
      userId,
    ]);
  },

  async incrementSessionVersion(db: DbExecutor, tenantId: string, userId: string): Promise<number> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId, id: userId },
          { $inc: { sessionVersion: 1 } },
          { session: db.mongo.session }
        );
      const updated = await this.findById(db, tenantId, userId);
      return updated?.sessionVersion ?? 1;
    }
    await db.execute(
      'UPDATE users SET session_version = COALESCE(session_version, 1) + 1 WHERE tenant_id = ? AND id = ?',
      [tenantId, userId]
    );
    const updated = await this.findById(db, tenantId, userId);
    return updated?.sessionVersion ?? 1;
  },

  async anonymizeSelf(db: DbExecutor, actor: Actor): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId: actor.tenantId, id: actor.id },
          {
            $set: {
              name: 'Deleted User',
              email: `deleted_${actor.id}@anonymised.local`,
              phone: '0000000000',
              status: 'deleted',
              updatedAt: new Date().toISOString(),
            },
            $unset: { defaultVehicleNumber: '' },
          },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute(
      `UPDATE users
       SET name = 'Deleted User',
           email = ?,
           phone = '0000000000',
           default_vehicle_number = NULL,
           status = 'deleted'
       WHERE tenant_id = ? AND id = ?`,
      [`deleted_${actor.id}@anonymised.local`, actor.tenantId, actor.id]
    );
  },

  async listForAdmin(
    db: DbExecutor,
    actor: Actor,
    filters: { q?: string; status?: string }
  ): Promise<UserDTO[]> {
    let allUsers: User[];
    if (db.client === 'mongodb' && db.mongo) {
      allUsers = await db.mongo.db
        .collection<User>('users')
        .find(
          { tenantId: actor.tenantId, status: { $ne: 'deleted' } },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const rows = await db.query<UserRow>(
        "SELECT * FROM users WHERE tenant_id = ? AND status != 'deleted' ORDER BY created_at DESC",
        [actor.tenantId]
      );
      allUsers = rows.map(mapUserRow);
    }

    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';
    return allUsers
      .filter((u) => {
        const matchText =
          !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
        const matchStatus =
          statusFilter === 'all' || u.status === statusFilter || u.role === statusFilter;
        return matchText && matchStatus;
      })
      .map(toUserDTO);
  },

  async setStatus(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    status: UserStatus
  ): Promise<User | null> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId, id: userId },
          { $set: { status, updatedAt: new Date().toISOString() } },
          { session: db.mongo.session }
        );
      return this.findById(db, tenantId, userId);
    }

    await db.execute('UPDATE users SET status = ? WHERE tenant_id = ? AND id = ?', [
      status,
      tenantId,
      userId,
    ]);
    return this.findById(db, tenantId, userId);
  },

  async setRole(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    role: UserRole
  ): Promise<User | null> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId, id: userId },
          { $set: { role, updatedAt: new Date().toISOString() }, $inc: { sessionVersion: 1 } },
          { session: db.mongo.session }
        );
      return this.findById(db, tenantId, userId);
    }

    await db.execute(
      'UPDATE users SET role = ?, session_version = COALESCE(session_version, 1) + 1 WHERE tenant_id = ? AND id = ?',
      [role, tenantId, userId]
    );
    return this.findById(db, tenantId, userId);
  },

  async updatePasswordHash(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    passwordHash: string
  ): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<User>('users')
        .updateOne(
          { tenantId, id: userId },
          { $set: { passwordHash } },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute('UPDATE users SET password_hash = ? WHERE tenant_id = ? AND id = ?', [
      passwordHash,
      tenantId,
      userId,
    ]);
  },

  async getLoginAttempt(
    db: DbExecutor,
    attemptKey: string
  ): Promise<{ failures: number[]; lockedUntil?: number }> {
    if (db.client === 'mongodb' && db.mongo) {
      const doc = await db.mongo.db
        .collection<LoginAttemptDoc>('login_attempts')
        .findOne({ attemptKey }, { projection: { _id: 0 }, session: db.mongo.session });
      return doc ? { failures: doc.failures, lockedUntil: doc.lockedUntil } : { failures: [] };
    }

    const row = await db.queryOne<{ failures_json: string; locked_until: number | null }>(
      'SELECT failures_json, locked_until FROM login_attempts WHERE attempt_key = ?',
      [attemptKey]
    );
    if (!row) return { failures: [] };
    try {
      return {
        failures: JSON.parse(row.failures_json) as number[],
        lockedUntil: row.locked_until ?? undefined,
      };
    } catch {
      return { failures: [] };
    }
  },

  async saveLoginAttempt(
    db: DbExecutor,
    attemptKey: string,
    failures: number[],
    lockedUntil?: number
  ): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      const updateDoc =
        lockedUntil !== undefined
          ? { $set: { attemptKey, failures, lockedUntil } }
          : { $set: { attemptKey, failures }, $unset: { lockedUntil: '' as const } };
      await db.mongo.db
        .collection<LoginAttemptDoc>('login_attempts')
        .updateOne({ attemptKey }, updateDoc, { upsert: true, session: db.mongo.session });
      return;
    }

    const existing = await db.queryOne<{ attempt_key: string }>(
      'SELECT attempt_key FROM login_attempts WHERE attempt_key = ?',
      [attemptKey]
    );
    if (existing) {
      await db.execute(
        'UPDATE login_attempts SET failures_json = ?, locked_until = ? WHERE attempt_key = ?',
        [JSON.stringify(failures), lockedUntil ?? null, attemptKey]
      );
    } else {
      await db.execute(
        'INSERT INTO login_attempts (attempt_key, failures_json, locked_until) VALUES (?, ?, ?)',
        [attemptKey, JSON.stringify(failures), lockedUntil ?? null]
      );
    }
  },

  async createResetToken(
    db: DbExecutor,
    tenantId: string,
    tokenHash: string,
    userId: string,
    expiresAt: number
  ): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ResetTokenDoc>('password_reset_tokens')
        .insertOne(
          { tokenHash, tenantId, userId, expiresAt, usedAt: null },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute(
      'INSERT INTO password_reset_tokens (token_hash, tenant_id, user_id, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)',
      [tokenHash, tenantId, userId, expiresAt]
    );
  },

  async findValidResetToken(
    db: DbExecutor,
    tenantId: string,
    tokenHash: string
  ): Promise<{ userId: string; expiresAt: number; usedAt: number | null } | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const doc = await db.mongo.db
        .collection<ResetTokenDoc>('password_reset_tokens')
        .findOne({ tenantId, tokenHash }, { projection: { _id: 0 }, session: db.mongo.session });
      return doc
        ? { userId: doc.userId, expiresAt: doc.expiresAt, usedAt: doc.usedAt }
        : null;
    }

    const row = await db.queryOne<{
      user_id: string;
      expires_at: number;
      used_at: number | null;
    }>(
      'SELECT user_id, expires_at, used_at FROM password_reset_tokens WHERE tenant_id = ? AND token_hash = ?',
      [tenantId, tokenHash]
    );
    if (!row) return null;
    return { userId: row.user_id, expiresAt: row.expires_at, usedAt: row.used_at };
  },

  async markResetTokenUsed(db: DbExecutor, tokenHash: string): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ResetTokenDoc>('password_reset_tokens')
        .updateOne(
          { tokenHash },
          { $set: { usedAt: Date.now() } },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute('UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?', [
      Date.now(),
      tokenHash,
    ]);
  },
};

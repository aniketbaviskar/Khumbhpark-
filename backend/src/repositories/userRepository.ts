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
  created_at: string;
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
    createdAt: row.created_at,
  };
}

export function toUserDTO(user: User): UserDTO {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}

export const userRepository = {
  async findById(db: DbExecutor, tenantId: string, id: string): Promise<User | null> {
    const row = await db.queryOne<UserRow>(
      'SELECT * FROM users WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapUserRow(row) : null;
  },

  async findByEmail(db: DbExecutor, tenantId: string, email: string): Promise<User | null> {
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
    const row = await db.queryOne<UserRow>(
      "SELECT * FROM users WHERE tenant_id = ? AND role = ? AND status = 'active' LIMIT 1",
      [tenantId, role]
    );
    return row ? mapUserRow(row) : null;
  },

  async create(db: DbExecutor, user: User): Promise<User> {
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
    input: { name: string; phone: string; defaultVehicleNumber?: string }
  ): Promise<User | null> {
    await db.execute(
      `UPDATE users SET name = ?, phone = ?, default_vehicle_number = COALESCE(?, default_vehicle_number)
       WHERE tenant_id = ? AND id = ? AND status != 'deleted'`,
      [
        input.name,
        input.phone,
        input.defaultVehicleNumber ?? null,
        actor.tenantId,
        actor.id,
      ]
    );
    return this.findById(db, actor.tenantId, actor.id);
  },

  async anonymizeSelf(db: DbExecutor, actor: Actor): Promise<void> {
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
    const rows = await db.query<UserRow>(
      "SELECT * FROM users WHERE tenant_id = ? AND status != 'deleted' ORDER BY created_at DESC",
      [actor.tenantId]
    );
    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';
    return rows
      .map(mapUserRow)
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
    await db.execute('UPDATE users SET role = ? WHERE tenant_id = ? AND id = ?', [
      role,
      tenantId,
      userId,
    ]);
    return this.findById(db, tenantId, userId);
  },

  async updatePasswordHash(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    passwordHash: string
  ): Promise<void> {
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
    await db.execute('UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?', [
      Date.now(),
      tokenHash,
    ]);
  },
};

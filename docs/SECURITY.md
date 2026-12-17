# KumbhPark — Security Controls

- **Password Hashing (`NFR-07`):** Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt (`scrypt$<saltHex>$<hashHex>`), verified with `crypto.timingSafeEqual`. Minimum password length: 8 characters. Plaintext passwords are never stored or logged.
- **Session Management (`FR-AUTH-05`, `FR-AUTH-06`, `NFR-08`):**
  - Signed `HttpOnly; SameSite=Lax` cookie (`kp_session`; `Secure` in production) using HMAC-SHA256 with `SESSION_SECRET` from environment.
  - Payload contains `{ uid, role, tenantId, iat, lastActivityAt }` — server validates user existence and `status === 'active'` on every request.
  - Idle timeout of 30 minutes (`IDLE_TIMEOUT_MS`); expired sessions return `401 SESSION_EXPIRED` and clear the cookie.
- **CSRF Protection (`NFR-09`):** Double-submit signed token (`kp_csrf` cookie + `X-CSRF-Token` request header) required on all state-changing routes (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Rate Limiting (`FR-AUTH-07`, `NFR-12`):**
  - Login attempts tracked per normalized email AND per IP: 5 failures within 10 minutes triggers a 15-minute lockout (`429 Too Many Requests`), logged to `audit_logs`.
  - General API / search rate limit protects against burst abuse.
- **5-Layer Defense in Depth (Architecture PDF p.4):**
  - **L1 Identity:** Session verification resolves authenticated `Actor` (`guest` when unauthenticated).
  - **L2 Route RBAC:** `requireRole(...)` rejects unauthorized roles with `403`.
  - **L3 Ownership Policy:** Services verify `listing.ownerId === actor.id` or `booking.visitorId === actor.id`.
  - **L4 Actor-Scoped Repositories:** Parameterized SQL queries only (`?` placeholders); no SQL string interpolation; repository methods accept `actor` and scope queries by `tenant_id` and ownership.
  - **L5 Database Controls:** Foreign keys, `CHECK`/enum constraints, `UNIQUE` constraints on email and idempotency keys.
- **Headers & CORS:** Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS in production, `X-Powered-By` disabled) and strict production CORS allowlist (`https://khumbhpark.vercel.app`, `APP_URL`, `CORS_ORIGINS`).
- **Payment & Media Verification:** Razorpay payment captures and webhooks verify timing-safe HMAC-SHA256 signatures (sandbox capture disabled in production); Cloudinary uploads enforce magic-byte header validation, size limits, and signed public IDs scoped to tenant/owner/listing.
- **Secrets & Error Leakage (`NFR-11`):** `SESSION_SECRET`, `DB_*`, `MONGODB_URI`, Razorpay, and Cloudinary keys read from environment only; `passwordHash` stripped from all User DTOs; payout UPI masked on reads; stack traces omitted in production responses.

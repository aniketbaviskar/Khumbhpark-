import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

interface ApiJson<T = Record<string, unknown>> {
  success: boolean;
  message?: string;
  code?: string;
  data: T;
}

describe('Integration: Phase 3 Auth Session Lifecycle, Profiles & Document Verification', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('tracks idempotent schema_migrations without breaking existing records', async () => {
    await ctx.db.initSchema();
    const row = await ctx.db.queryOne<{ version: string }>(
      "SELECT version FROM schema_migrations WHERE version = '20261210_001_phase3_auth_profiles'"
    );
    assert.ok(row, 'Phase 3 migration record should exist');
  });

  it('invalidates active session cookies after POST /auth/logout-all', async () => {
    const visitorA = ctx.client();
    const loginRes = await visitorA.json<ApiJson>('POST', '/api/v1/auth/demo-login', {
      role: 'visitor',
    });
    assert.equal(loginRes.status, 200);

    const meBefore = await visitorA.json<ApiJson<{ user: { id: string } | null }>>(
      'GET',
      '/api/v1/auth/me'
    );
    assert.equal(meBefore.status, 200);
    assert.ok(meBefore.body.data.user);

    // Clone session cookie onto a second client to simulate another active device
    const visitorB = ctx.client();
    const cookieHeader = loginRes.res.headers.getSetCookie().find((c) => c.startsWith('kp_session='));
    assert.ok(cookieHeader, 'kp_session cookie should be set');
    visitorB.setCookieRaw('kp_session', cookieHeader.split(';')[0].slice('kp_session='.length));

    const logoutAllRes = await visitorA.json<ApiJson>('POST', '/api/v1/auth/logout-all');
    assert.equal(logoutAllRes.status, 200);

    const meAfter = await visitorB.json<ApiJson>('GET', '/api/v1/auth/me');
    assert.equal(meAfter.status, 401);
    assert.equal(meAfter.body.code, 'SESSION_EXPIRED');
  });

  it('persists preferredLanguage on PATCH /users/me', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const updateRes = await visitor.json<ApiJson<{ user: { preferredLanguage: string } }>>(
      'PATCH',
      '/api/v1/users/me',
      {
        name: 'Ramesh Kulkarni',
        phone: '9822044110',
        defaultVehicleNumber: 'MH 12 RT 4821',
        preferredLanguage: 'mr',
      }
    );
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.user.preferredLanguage, 'mr');
  });

  it('enforces RBAC on owner_profiles and verifies listing documents via admin', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });
    const forbiddenProfile = await visitor.json('PUT', '/api/v1/owner/profile', {
      propertyType: 'residential',
    });
    assert.equal(forbiddenProfile.status, 403);

    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });
    const profileRes = await owner.json<ApiJson<{ profile: { propertyType: string } }>>(
      'PUT',
      '/api/v1/owner/profile',
      {
        propertyType: 'residential',
        payoutUpi: 'sunita.d@okicici',
      }
    );
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.profile.propertyType, 'residential');

    const docRes = await owner.json<ApiJson<{ document: { id: string } }>>(
      'POST',
      '/api/v1/owner/listings/space-1/documents',
      {
        docType: 'ownership',
        docLabel: '7/12 Property Extract',
        fileRef: 'uploads/docs/space-1-ownership.pdf',
      }
    );
    assert.equal(docRes.status, 201);
    const docId = docRes.body.data.document.id;

    const listDocsRes = await owner.json<ApiJson<{ documents: Array<{ id: string }> }>>(
      'GET',
      '/api/v1/owner/listings/space-1/documents'
    );
    assert.equal(listDocsRes.status, 200);
    assert.ok(listDocsRes.body.data.documents.some((d) => d.id === docId));

    const admin = ctx.client();
    await admin.json('POST', '/api/v1/auth/demo-login', { role: 'admin' });
    const verifyRes = await admin.json<ApiJson<{ document: { verificationStatus: string } }>>(
      'POST',
      `/api/v1/admin/documents/${docId}/verify`,
      {
        status: 'verified',
        notes: 'Ownership verified against municipal tax receipt.',
      }
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.document.verificationStatus, 'verified');
  });
});

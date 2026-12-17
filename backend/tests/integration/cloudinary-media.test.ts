import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createTestApp } from '../fixtures/testApp.ts';
import { MediaService } from '../../src/services/mediaService.ts';
import { mediaRepository } from '../../src/repositories/mediaRepository.ts';
import type { DbExecutor } from '../../src/config/database.ts';

const JPEG_HEADER_HEX = 'ffd8ffe000104a46';
const PNG_HEADER_HEX = '89504e470d0a1a0a';
const SVG_HEADER_HEX = '3c73766720786d6c'; // "<svg xml"
const EXE_HEADER_HEX = '4d5a900003000000'; // "MZ..."

const VALID_JPEG_BASE64 =
  'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
const FAKE_JPEG_BASE64 =
  'data:image/jpeg;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64');

const CLOUD_CFG = {
  cloudinaryCloudName: 'kumbhpark-test-cloud',
  cloudinaryApiKey: 'test-api-key-123',
  cloudinaryApiSecret: 'super-secret-cloudinary-key-do-not-leak',
};

function baseListingPayload(photos?: unknown[]) {
  return {
    title: 'Godavari Ghat Safe Parking',
    area: 'Panchavati',
    landmarkNote: 'Near Ramkund Gate',
    description: 'Paved private courtyard parking for Kumbh visitors.',
    vehicleType: 'car',
    pricePerHour: 40,
    capacity: 6,
    photos,
  };
}

test('Cloudinary media authorization: valid JPEG and PNG signatures, scoped folder, EXIF strip, secret never exposed', async () => {
  const ctx = await createTestApp(CLOUD_CFG);
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // Get an existing listing owned by this owner
    const listRes = await owner.json<{ success: boolean; data: { listings: Array<{ id: string; ownerId: string }> } }>(
      'GET',
      '/api/v1/owner/listings'
    );
    assert.equal(listRes.status, 200);
    const ownedListingId = listRes.body.data.listings[0].id;
    const ownerId = listRes.body.data.listings[0].ownerId;

    // 1. Valid JPEG upload authorization for existing listing (default full_public_id mode)
    const jpegAuth = await owner.json<{
      success: boolean;
      data: {
        configured: boolean;
        folderMode: string;
        uploadUrl: string;
        cloudName: string;
        apiKey: string;
        timestamp: number;
        signature: string;
        folder?: string;
        publicId: string;
        expectedFullPublicId: string;
        allowedFormats: string;
        overwrite: string;
        transformation: string;
        maxFileSizeBytes: number;
      };
    }>('POST', '/api/v1/owner/media/photo-signature', {
      listingId: ownedListingId,
      fileName: 'front-gate.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 512_000,
      fileHeaderHex: JPEG_HEADER_HEX,
      existingPhotoCount: 0,
    });

    assert.equal(jpegAuth.status, 200);
    assert.equal(jpegAuth.body.success, true);
    assert.equal(jpegAuth.body.data.configured, true);
    assert.equal(jpegAuth.body.data.folderMode, 'full_public_id');
    assert.equal(jpegAuth.body.data.folder, undefined);
    assert.equal(
      jpegAuth.body.data.uploadUrl,
      `https://api.cloudinary.com/v1_1/${CLOUD_CFG.cloudinaryCloudName}/image/upload`
    );
    assert.equal(jpegAuth.body.data.cloudName, CLOUD_CFG.cloudinaryCloudName);
    assert.equal(jpegAuth.body.data.apiKey, CLOUD_CFG.cloudinaryApiKey);
    assert.equal(jpegAuth.body.data.allowedFormats, 'jpg,png');
    assert.equal(jpegAuth.body.data.overwrite, 'false');
    assert.equal(jpegAuth.body.data.transformation, 'fl_strip_profile');
    assert.ok(
      jpegAuth.body.data.publicId.startsWith(`kumbhpark/${ctx.cfg.tenantId}/listings/${ownedListingId}/`)
    );
    assert.equal(jpegAuth.body.data.expectedFullPublicId, jpegAuth.body.data.publicId);

    // Verify secret is NEVER leaked anywhere in response
    const rawResponseText = JSON.stringify(jpegAuth.body);
    assert.equal(rawResponseText.includes(CLOUD_CFG.cloudinaryApiSecret), false);

    // Verify signature matches Cloudinary SHA-1 specification (with overwrite=false)
    const expectedToSign = [
      `allowed_formats=${jpegAuth.body.data.allowedFormats}`,
      `overwrite=${jpegAuth.body.data.overwrite}`,
      `public_id=${jpegAuth.body.data.publicId}`,
      `timestamp=${jpegAuth.body.data.timestamp}`,
      `transformation=${jpegAuth.body.data.transformation}`,
    ].join('&');
    const expectedSig = crypto
      .createHash('sha1')
      .update(`${expectedToSign}${CLOUD_CFG.cloudinaryApiSecret}`)
      .digest('hex');
    assert.equal(jpegAuth.body.data.signature, expectedSig);

    // 2. Valid PNG upload authorization for new draft listing (no listingId yet)
    const pngAuth = await owner.json<{
      success: boolean;
      data: { publicId: string; expectedFullPublicId: string; signature: string };
    }>('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'courtyard.png',
      mimeType: 'image/png',
      sizeBytes: 1_024_000,
      fileHeaderHex: PNG_HEADER_HEX,
      existingPhotoCount: 1,
    });
    assert.equal(pngAuth.status, 200);
    assert.ok(
      pngAuth.body.data.publicId.startsWith(`kumbhpark/${ctx.cfg.tenantId}/owners/${ownerId}/drafts/`)
    );

    // 3. Saving listing with validated Cloudinary metadata succeeds
    const fullPublicId = pngAuth.body.data.expectedFullPublicId;
    const cloudinaryUrl = `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1733900000/${fullPublicId}.png`;
    const createRes = await owner.json<{
      success: boolean;
      data: { listing: { id: string; photos?: Array<{ url?: string; publicId?: string; sizeBytes: number }> } };
    }>(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'photo-1',
          name: 'courtyard.png',
          url: cloudinaryUrl,
          publicId: fullPublicId,
          sizeBytes: 1_024_000,
          format: 'png',
          width: 1280,
          height: 720,
        },
      ])
    );
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.listing.photos?.[0]?.url, cloudinaryUrl);
    assert.equal(createRes.body.data.listing.photos?.[0]?.publicId, fullPublicId);
    assert.equal(createRes.body.data.listing.photos?.[0]?.sizeBytes, 1_024_000);
  } finally {
    await ctx.close();
  }
});

test('Cloudinary media security: rejects invalid signatures, SVG/EXE, oversized files, max 3 photos', async () => {
  const ctx = await createTestApp(CLOUD_CFG);
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // SVG masquerading as JPEG
    const svgAsJpg = await owner.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'xss.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      fileHeaderHex: SVG_HEADER_HEX,
    });
    assert.equal(svgAsJpg.status, 422);

    // Executable masquerading as PNG
    const exeAsPng = await owner.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'payload.png',
      mimeType: 'image/png',
      sizeBytes: 4096,
      fileHeaderHex: EXE_HEADER_HEX,
    });
    assert.equal(exeAsPng.status, 422);

    // Unsupported SVG MIME type
    const svgMime = await owner.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'diagram.svg',
      mimeType: 'image/svg+xml',
      sizeBytes: 1024,
      fileHeaderHex: SVG_HEADER_HEX,
    });
    assert.equal(svgMime.status, 422);

    // Oversized file (> 2 MB)
    const oversized = await owner.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'huge.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2 * 1024 * 1024 + 1,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(oversized.status, 422);

    // Exceeding max 3 photos
    const tooMany = await owner.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'fourth.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 100_000,
      fileHeaderHex: JPEG_HEADER_HEX,
      existingPhotoCount: 3,
    });
    assert.equal(tooMany.status, 422);
  } finally {
    await ctx.close();
  }
});

test('Cloudinary media authorization: enforces owner auth & listing ownership', async () => {
  const ctx = await createTestApp(CLOUD_CFG);
  try {
    const anon = ctx.client();
    const anonRes = await anon.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'gate.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(anonRes.status, 401);

    const visitor = ctx.client();
    assert.equal(await visitor.login('ramesh.k@example.in', 'Kumbh2027!'), 200);
    const visitorRes = await visitor.json('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'gate.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(visitorRes.status, 403);

    // Owner A's listing ID
    const ownerA = ctx.client();
    assert.equal(await ownerA.login('sunita.d@example.in', 'Kumbh2027!'), 200);
    const listRes = await ownerA.json<{ data: { listings: Array<{ id: string }> } }>(
      'GET',
      '/api/v1/owner/listings'
    );
    const ownerAListingId = listRes.body.data.listings[0].id;

    // Register a second owner (Owner B)
    const ownerB = ctx.client();
    const regRes = await ownerB.json('POST', '/api/v1/auth/register', {
      name: 'Second Owner',
      email: 'owner2@kumbhpark.in',
      phone: '9876543219',
      password: 'OwnerB@12345',
      role: 'owner',
    });
    assert.equal(regRes.status, 201);

    // Owner B cannot request upload signature for Owner A's listing
    const idorRes = await ownerB.json('POST', '/api/v1/owner/media/photo-signature', {
      listingId: ownerAListingId,
      fileName: 'gate.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(idorRes.status, 403);
  } finally {
    await ctx.close();
  }
});

test('Cloudinary asset validation: rejects arbitrary external URLs, wrong cloud, SVG URLs, and cross-owner publicIds', async () => {
  const ctx = await createTestApp(CLOUD_CFG);
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // Arbitrary external domain
    const externalRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'evil.jpg',
          url: 'https://evil.example.com/malicious.jpg',
          publicId: `kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_1`,
          sizeBytes: 50_000,
        },
      ])
    );
    assert.equal(externalRes.status, 422);

    // Wrong Cloudinary cloud name
    const wrongCloudRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'other.jpg',
          url: `https://res.cloudinary.com/other-cloud/image/upload/v1/kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_1.jpg`,
          publicId: `kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_1`,
          sizeBytes: 50_000,
        },
      ])
    );
    assert.equal(wrongCloudRes.status, 422);

    // SVG extension on Cloudinary URL
    const svgUrlRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'bad.svg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_1.svg`,
          publicId: `kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_1`,
          sizeBytes: 50_000,
        },
      ])
    );
    assert.equal(svgUrlRes.status, 422);

    // Cross-owner publicId
    const crossOwnerRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'stolen.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/kumbhpark/${ctx.cfg.tenantId}/owners/another-owner-id/drafts/photo_1.jpg`,
          publicId: `kumbhpark/${ctx.cfg.tenantId}/owners/another-owner-id/drafts/photo_1`,
          sizeBytes: 50_000,
        },
      ])
    );
    assert.equal(crossOwnerRes.status, 422);
  } finally {
    await ctx.close();
  }
});

test('Unconfigured Cloudinary returns 503 safely and preserves legacy Base64 photo compatibility', async () => {
  const ctx = await createTestApp(); // No Cloudinary credentials
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // Requesting Cloudinary signature when unconfigured returns 503 without faking success
    const sigRes = await owner.json<{ success: boolean; code: string }>(
      'POST',
      '/api/v1/owner/media/photo-signature',
      {
        fileName: 'gate.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 10_000,
        fileHeaderHex: JPEG_HEADER_HEX,
      }
    );
    assert.equal(sigRes.status, 503);
    assert.equal(sigRes.body.success, false);
    assert.equal(sigRes.body.code, 'MEDIA_STORAGE_UNCONFIGURED');

    // Legacy valid Base64 JPEG still works
    const legacyRes = await owner.json<{
      success: boolean;
      data: { listing: { photos?: Array<{ dataUrl?: string }> } };
    }>('POST', '/api/v1/owner/listings', baseListingPayload([
      {
        id: 'legacy-1',
        name: 'gate.jpg',
        dataUrl: VALID_JPEG_BASE64,
        sizeBytes: 10_000,
      },
    ]));
    assert.equal(legacyRes.status, 201);
    assert.equal(legacyRes.body.data.listing.photos?.[0]?.dataUrl, VALID_JPEG_BASE64);

    // Fake Base64 (SVG payload with image/jpeg prefix) is rejected by magic-byte check
    const fakeLegacyRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'fake-1',
          name: 'fake.jpg',
          dataUrl: FAKE_JPEG_BASE64,
          sizeBytes: 10_000,
        },
      ])
    );
    assert.equal(fakeLegacyRes.status, 422);
  } finally {
    await ctx.close();
  }
});

test('Cloudinary hardening: classic_folder mode, expired authorization, forged publicId, cross-listing reuse, format mismatch, and dry-run cleanup', async () => {
  const ctx = await createTestApp({
    ...CLOUD_CFG,
    cloudinaryFolderMode: 'classic_folder',
  });
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // 1. Classic folder mode returns separate folder + leaf publicId and valid signature
    const classicAuth = await owner.json<{
      success: boolean;
      data: {
        folderMode: string;
        folder?: string;
        publicId: string;
        expectedFullPublicId: string;
        timestamp: number;
        signature: string;
        overwrite: string;
      };
    }>('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'classic.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 50_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(classicAuth.status, 200);
    assert.equal(classicAuth.body.data.folderMode, 'classic_folder');
    assert.ok(classicAuth.body.data.folder?.startsWith(`kumbhpark/${ctx.cfg.tenantId}/owners/`));
    assert.equal(
      classicAuth.body.data.expectedFullPublicId,
      `${classicAuth.body.data.folder}/${classicAuth.body.data.publicId}`
    );

    const classicToSign = [
      `allowed_formats=jpg,png`,
      `folder=${classicAuth.body.data.folder}`,
      `overwrite=${classicAuth.body.data.overwrite}`,
      `public_id=${classicAuth.body.data.publicId}`,
      `timestamp=${classicAuth.body.data.timestamp}`,
      `transformation=fl_strip_profile`,
    ].join('&');
    const classicExpectedSig = crypto
      .createHash('sha1')
      .update(`${classicToSign}${CLOUD_CFG.cloudinaryApiSecret}`)
      .digest('hex');
    assert.equal(classicAuth.body.data.signature, classicExpectedSig);

    // 2. Format mismatch (authorized jpg, attempting to attach png) is rejected
    const fullId = classicAuth.body.data.expectedFullPublicId;
    const mismatchRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'classic.png',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${fullId}.png`,
          publicId: fullId,
          sizeBytes: 50_000,
          format: 'png',
        },
      ])
    );
    assert.equal(mismatchRes.status, 422);

    // 3. Valid attachment succeeds and marks asset as attached
    const validAttachRes = await owner.json<{ data: { listing: { id: string } } }>(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'classic.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${fullId}.jpg`,
          publicId: fullId,
          sizeBytes: 50_000,
          format: 'jpg',
        },
      ])
    );
    assert.equal(validAttachRes.status, 201);

    // 4. Cross-listing reuse of already-attached asset is rejected
    const reuseRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p1',
          name: 'classic.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${fullId}.jpg`,
          publicId: fullId,
          sizeBytes: 50_000,
          format: 'jpg',
        },
      ])
    );
    assert.equal(reuseRes.status, 422);

    // 5. Forged publicId without server upload authorization is rejected
    const forgedPublicId = `kumbhpark/${ctx.cfg.tenantId}/owners/user-owner-1/drafts/photo_forged_999`;
    const forgedRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p-forged',
          name: 'forged.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${forgedPublicId}.jpg`,
          publicId: forgedPublicId,
          sizeBytes: 50_000,
          format: 'jpg',
        },
      ])
    );
    assert.equal(forgedRes.status, 422);

    // 6. Expired server-side timestamp authorization is rejected
    const expAuth = await owner.json<{
      data: { expectedFullPublicId: string };
    }>('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'expired.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 40_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(expAuth.status, 200);
    const expPublicId = expAuth.body.data.expectedFullPublicId;
    const oldTs = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    await ctx.db.execute(
      `UPDATE media_assets SET expires_at = ?, attachment_expires_at = ?, created_at = ? WHERE public_id = ?`,
      [oldTs, oldTs, oldTs, expPublicId]
    );
    const expiredRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p-exp',
          name: 'expired.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${expPublicId}.jpg`,
          publicId: expPublicId,
          sizeBytes: 40_000,
          format: 'jpg',
        },
      ])
    );
    assert.equal(expiredRes.status, 422);

    // 7. Dry-run abandoned upload cleanup identifies >24h unattached asset without deleting it
    const mediaService = new MediaService(ctx.db, ctx.cfg);
    const dryRunResult = await mediaService.cleanupAbandonedUploads({
      tenantId: ctx.cfg.tenantId,
      olderThanHours: 24,
      dryRun: true,
    });
    assert.equal(dryRunResult.dryRun, true);
    assert.equal(dryRunResult.deletedCount, 0);
    assert.equal(dryRunResult.candidateCount, 1);
    assert.equal(dryRunResult.candidates[0].publicId, expPublicId);
  } finally {
    await ctx.close();
  }
});

test('Phase 5.4A.2: concurrent attachment, separate expiry windows, rollback, removal, deletion, cleanup race, and adapters', async () => {
  const ctx = await createTestApp(CLOUD_CFG);
  try {
    const owner = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);

    // 1. Separate expiry windows: signatureExpiresAt (5 min) vs attachmentExpiresAt (60 min)
    const authRes = await owner.json<{
      data: {
        expectedFullPublicId: string;
        signatureExpiresAt: string;
        attachmentExpiresAt: string;
      };
    }>('POST', '/api/v1/owner/media/photo-signature', {
      fileName: 'concurrent.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 50_000,
      fileHeaderHex: JPEG_HEADER_HEX,
    });
    assert.equal(authRes.status, 200);
    const sigExpMs = new Date(authRes.body.data.signatureExpiresAt).getTime();
    const attExpMs = new Date(authRes.body.data.attachmentExpiresAt).getTime();
    assert.ok(attExpMs - sigExpMs >= 54 * 60 * 1000, 'attachment window should be 55m longer than signature window');

    const concurrentPublicId = authRes.body.data.expectedFullPublicId;
    const concurrentPhoto = {
      id: 'p-conc',
      name: 'concurrent.jpg',
      url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${concurrentPublicId}.jpg`,
      publicId: concurrentPublicId,
      sizeBytes: 50_000,
      format: 'jpg',
    };

    // Simulate 10 minutes elapsed (signature expired, attachment window still valid)
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await ctx.db.execute(
      `UPDATE media_assets SET expires_at = ? WHERE public_id = ?`,
      [tenMinAgo, concurrentPublicId]
    );

    // 2. Two concurrent attempts to attach the same asset to two listings -> only 1 succeeds
    const [resA, resB] = await Promise.all([
      owner.json<{ data: { listing: { id: string } } }>(
        'POST',
        '/api/v1/owner/listings',
        baseListingPayload([concurrentPhoto])
      ),
      owner.json<{ data: { listing: { id: string } } }>(
        'POST',
        '/api/v1/owner/listings',
        baseListingPayload([concurrentPhoto])
      ),
    ]);
    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 422]);
    const createdListingId =
      resA.status === 201 ? resA.body.data.listing.id : resB.body.data.listing.id;

    // 3. Legacy migration row (attachment_expires_at IS NULL) with expired expires_at is rejected (never extended)
    const legacyAuth = await owner.json<{ data: { expectedFullPublicId: string } }>(
      'POST',
      '/api/v1/owner/media/photo-signature',
      {
        fileName: 'legacy-exp.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 40_000,
        fileHeaderHex: JPEG_HEADER_HEX,
      }
    );
    const legacyExpId = legacyAuth.body.data.expectedFullPublicId;
    await ctx.db.execute(
      `UPDATE media_assets SET expires_at = ?, attachment_expires_at = NULL WHERE public_id = ?`,
      [tenMinAgo, legacyExpId]
    );
    const legacyExpRes = await owner.json(
      'POST',
      '/api/v1/owner/listings',
      baseListingPayload([
        {
          id: 'p-leg',
          name: 'legacy-exp.jpg',
          url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${legacyExpId}.jpg`,
          publicId: legacyExpId,
          sizeBytes: 40_000,
          format: 'jpg',
        },
      ])
    );
    assert.equal(legacyExpRes.status, 422);

    // 4. Failed listing update rolls back and keeps new photo authorized (not attached)
    const retainAuth = await owner.json<{ data: { expectedFullPublicId: string } }>(
      'POST',
      '/api/v1/owner/media/photo-signature',
      {
        fileName: 'retain.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 40_000,
        fileHeaderHex: JPEG_HEADER_HEX,
      }
    );
    const retainPublicId = retainAuth.body.data.expectedFullPublicId;
    const retainPhoto = {
      id: 'p-retain',
      name: 'retain.jpg',
      url: `https://res.cloudinary.com/${CLOUD_CFG.cloudinaryCloudName}/image/upload/v1/${retainPublicId}.jpg`,
      publicId: retainPublicId,
      sizeBytes: 40_000,
      format: 'jpg',
    };

    // Trigger failure on updateOwned (non-existent listingId)
    const failedUpdateRes = await owner.json(
      'PUT',
      '/api/v1/owner/listings/non-existent-id',
      baseListingPayload([retainPhoto])
    );
    assert.equal(failedUpdateRes.status, 404);
    const afterFailedUpdate = await mediaRepository.findByPublicId(
      ctx.db,
      ctx.cfg.tenantId,
      retainPublicId
    );
    assert.equal(afterFailedUpdate?.status, 'authorized');

    // 5. Photo removal lifecycle: attach retainPhoto, remove concurrentPhoto -> concurrentPhoto becomes orphaned, retainPhoto stays attached
    const editRes = await owner.json(
      'PUT',
      `/api/v1/owner/listings/${createdListingId}`,
      baseListingPayload([retainPhoto])
    );
    assert.equal(editRes.status, 200);

    const removedRecord = await mediaRepository.findByPublicId(
      ctx.db,
      ctx.cfg.tenantId,
      concurrentPublicId
    );
    const retainedRecord = await mediaRepository.findByPublicId(
      ctx.db,
      ctx.cfg.tenantId,
      retainPublicId
    );
    assert.equal(removedRecord?.status, 'orphaned');
    assert.ok(removedRecord?.orphanedAt);
    assert.equal(retainedRecord?.status, 'attached');

    // 6. Cleanup racing with attachment: markDeleted refuses to delete an attached asset
    const deleteAttached = await mediaRepository.markDeleted(
      ctx.db,
      ctx.cfg.tenantId,
      retainPublicId
    );
    assert.equal(deleteAttached, false);

    // 7. Listing deletion lifecycle: soft-removing listing marks retained photo orphaned
    const delListingRes = await owner.json(
      'DELETE',
      `/api/v1/owner/listings/${createdListingId}`
    );
    assert.equal(delListingRes.status, 200);
    const afterDeleteRecord = await mediaRepository.findByPublicId(
      ctx.db,
      ctx.cfg.tenantId,
      retainPublicId
    );
    assert.equal(afterDeleteRecord?.status, 'orphaned');

    // 8. Cleanup non-dry-run with mocked fetch: recovers cleanly on Cloudinary 500, deletes on 200
    const mediaService = new MediaService(ctx.db, ctx.cfg);
    const oldOrphanTs = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    await ctx.db.execute(
      `UPDATE media_assets SET orphaned_at = ?, created_at = ? WHERE public_id = ?`,
      [oldOrphanTs, oldOrphanTs, retainPublicId]
    );

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'cloudinary down' }), { status: 500 })) as typeof fetch;
      const failedCleanup = await mediaService.cleanupAbandonedUploads({
        tenantId: ctx.cfg.tenantId,
        olderThanHours: 24,
        dryRun: false,
      });
      assert.equal(failedCleanup.deletedCount, 0);
      assert.ok(failedCleanup.failedCount >= 1);
      const stillOrphaned = await mediaRepository.findByPublicId(
        ctx.db,
        ctx.cfg.tenantId,
        retainPublicId
      );
      assert.equal(stillOrphaned?.status, 'orphaned');

      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ result: 'ok' }), { status: 200 })) as typeof fetch;
      const okCleanup = await mediaService.cleanupAbandonedUploads({
        tenantId: ctx.cfg.tenantId,
        olderThanHours: 24,
        dryRun: false,
      });
      assert.ok(okCleanup.deletedCount >= 1);
      const markedDeleted = await mediaRepository.findByPublicId(
        ctx.db,
        ctx.cfg.tenantId,
        retainPublicId
      );
      assert.equal(markedDeleted?.status, 'deleted');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 9. Adapter parity (mocked MySQL & MongoDB executors for attachAtomically)
    const mysqlMock: DbExecutor = {
      client: 'mysql',
      query: async () => [],
      queryOne: async () => null,
      execute: async () => ({ changes: 1 }),
      forUpdateSuffix: () => ' FOR UPDATE',
    };
    assert.equal(
      await mediaRepository.attachAtomically(mysqlMock, {
        tenantId: 't1',
        publicId: 'p1',
        ownerId: 'o1',
        listingId: 'l1',
        attachedAt: new Date().toISOString(),
        nowIso: new Date().toISOString(),
      }),
      true
    );

    const mongoMock: DbExecutor = {
      client: 'mongodb',
      mongo: {
        db: {
          collection: () => ({
            updateOne: async () => ({ matchedCount: 0 }),
          }),
        } as never,
      },
      query: async () => [],
      queryOne: async () => null,
      execute: async () => ({ changes: 0 }),
      forUpdateSuffix: () => '',
    };
    assert.equal(
      await mediaRepository.attachAtomically(mongoMock, {
        tenantId: 't1',
        publicId: 'p1',
        ownerId: 'o1',
        listingId: 'l1',
        attachedAt: new Date().toISOString(),
        nowIso: new Date().toISOString(),
      }),
      false
    );
  } finally {
    await ctx.close();
  }
});

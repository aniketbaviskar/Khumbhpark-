import crypto from 'crypto';
import { DatabaseClient, DbExecutor } from '../config/database.ts';
import { EnvConfig } from '../config/env.ts';
import {
  ALLOWED_PHOTO_MIMES,
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_SIZE_BYTES,
} from '../constants/index.ts';
import { Actor, ParkingPhoto } from '../models/types.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { MediaAssetRecord, mediaRepository } from '../repositories/mediaRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';

const JPEG_MAGIC_HEX = 'ffd8ff';
const PNG_MAGIC_HEX = '89504e470d0a1a0a';
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const SIGNATURE_TTL_SECONDS = 300; // 5 minutes
const ATTACHMENT_TTL_SECONDS = 3600; // 60 minutes

export interface PhotoUploadAuthInput {
  listingId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileHeaderHex: string;
  existingPhotoCount?: number;
}

export interface PhotoUploadAuthorization {
  configured: true;
  authorizationId: string;
  folderMode: 'full_public_id' | 'classic_folder';
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder?: string;
  publicId: string;
  expectedFullPublicId: string;
  allowedFormats: string;
  overwrite: 'false';
  transformation: string;
  maxFileSizeBytes: number;
  expiresAt: string;
  signatureExpiresAt: string;
  attachmentExpiresAt: string;
}

export interface AbandonedMediaCleanupResult {
  dryRun: boolean;
  cutoffIso: string;
  candidateCount: number;
  skippedReferencedCount: number;
  deletedCount: number;
  failedCount: number;
  candidates: Array<{ id: string; publicId: string; ownerId: string; status: string; createdAt: string }>;
}

export function validateImageSignatureHex(mimeType: string, rawHeaderHex: string): boolean {
  const normalizedMime = mimeType.trim().toLowerCase();
  const hex = rawHeaderHex.replace(/\s+/g, '').toLowerCase();
  if (!/^[0-9a-f]+$/.test(hex)) {
    return false;
  }
  if (normalizedMime === 'image/jpeg') {
    return hex.length >= JPEG_MAGIC_HEX.length && hex.startsWith(JPEG_MAGIC_HEX);
  }
  if (normalizedMime === 'image/png') {
    return hex.length >= PNG_MAGIC_HEX.length && hex.startsWith(PNG_MAGIC_HEX);
  }
  return false;
}

export function validateBase64ImageHeader(mimeType: string, dataUrl: string): boolean {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return false;
  const base64Part = dataUrl.slice(commaIdx + 1, commaIdx + 25);
  if (!base64Part) return false;
  try {
    const buf = Buffer.from(base64Part, 'base64');
    if (buf.length < 3) return false;
    return validateImageSignatureHex(mimeType, buf.subarray(0, 8).toString('hex'));
  } catch {
    return false;
  }
}

function hasAllowedImageExtension(fileName: string): boolean {
  const trimmed = fileName.trim().toLowerCase();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0) return false;
  return ALLOWED_EXTENSIONS.has(trimmed.slice(dotIdx));
}

export function signCloudinaryParams(
  params: Record<string, string | number | undefined>,
  apiSecret: string
): string {
  const serialized = Object.keys(params)
    .sort()
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto
    .createHash('sha1')
    .update(`${serialized}${apiSecret}`)
    .digest('hex');
}

export class MediaService {
  private readonly db: DatabaseClient;
  private readonly cfg: EnvConfig;

  constructor(db: DatabaseClient, cfg: EnvConfig) {
    this.db = db;
    this.cfg = cfg;
  }

  isCloudinaryConfigured(): boolean {
    return Boolean(
      this.cfg.cloudinaryCloudName &&
        this.cfg.cloudinaryApiKey &&
        this.cfg.cloudinaryApiSecret
    );
  }

  async createPhotoUploadAuthorization(
    actor: Actor,
    input: PhotoUploadAuthInput
  ): Promise<PhotoUploadAuthorization> {
    const mimeType = typeof input.mimeType === 'string' ? input.mimeType.trim().toLowerCase() : '';
    if (!ALLOWED_PHOTO_MIMES.includes(mimeType as (typeof ALLOWED_PHOTO_MIMES)[number])) {
      throw AppError.validation('Only JPEG or PNG photos are accepted.', [
        { field: 'mimeType', message: 'Only image/jpeg and image/png are supported.' },
      ]);
    }

    const fileName = typeof input.fileName === 'string' ? input.fileName.trim() : '';
    if (!fileName || fileName.length > 180 || !hasAllowedImageExtension(fileName)) {
      throw AppError.validation('Invalid photo filename. Only .jpg, .jpeg, or .png files are allowed.', [
        { field: 'fileName', message: 'File extension must be .jpg, .jpeg, or .png.' },
      ]);
    }

    const sizeBytes = Number(input.sizeBytes);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PHOTO_SIZE_BYTES) {
      throw AppError.validation('Each photo must be 2 MB or smaller.', [
        { field: 'sizeBytes', message: `Photo size must be between 1 byte and ${MAX_PHOTO_SIZE_BYTES} bytes.` },
      ]);
    }

    const fileHeaderHex = typeof input.fileHeaderHex === 'string' ? input.fileHeaderHex : '';
    if (!validateImageSignatureHex(mimeType, fileHeaderHex)) {
      throw AppError.validation('Invalid file signature. File contents do not match a valid JPEG or PNG image.', [
        { field: 'fileHeaderHex', message: 'File binary signature does not match JPEG or PNG.' },
      ]);
    }

    const existingPhotoCount =
      input.existingPhotoCount !== undefined ? Number(input.existingPhotoCount) : 0;
    if (
      !Number.isInteger(existingPhotoCount) ||
      existingPhotoCount < 0 ||
      existingPhotoCount >= MAX_LISTING_PHOTOS
    ) {
      throw AppError.validation(`Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing.`, [
        { field: 'existingPhotoCount', message: `Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing.` },
      ]);
    }

    let scopedListingId: string | undefined;
    let folder = `kumbhpark/${actor.tenantId}/owners/${actor.id}/drafts`;
    if (input.listingId) {
      const listingId = input.listingId.trim();
      const listing = await listingRepository.findById(this.db, actor.tenantId, listingId, true);
      if (!listing || listing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (listing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }
      scopedListingId = listingId;
      folder = `kumbhpark/${actor.tenantId}/listings/${listingId}`;
    }

    const cloudName = this.cfg.cloudinaryCloudName?.trim() || '';
    const apiKey = this.cfg.cloudinaryApiKey?.trim() || '';
    const apiSecret = this.cfg.cloudinaryApiSecret?.trim() || '';

    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppError(
        503,
        'Cloudinary media upload is not configured on this server. Legacy Base64 upload remains available.',
        'MEDIA_STORAGE_UNCONFIGURED'
      );
    }

    const folderMode =
      this.cfg.cloudinaryFolderMode === 'classic_folder' ? 'classic_folder' : 'full_public_id';
    const timestamp = Math.floor(Date.now() / 1000);
    const leafId = `photo_${timestamp}_${crypto.randomBytes(6).toString('hex')}`;
    const expectedFullPublicId = `${folder}/${leafId}`;
    const publicId = folderMode === 'full_public_id' ? expectedFullPublicId : leafId;
    const folderParam = folderMode === 'classic_folder' ? folder : undefined;
    const allowedFormats = 'jpg,png';
    const overwrite = 'false' as const;
    const transformation = 'fl_strip_profile';
    const signatureExpiresAt = new Date((timestamp + SIGNATURE_TTL_SECONDS) * 1000).toISOString();
    const attachmentExpiresAt = new Date((timestamp + ATTACHMENT_TTL_SECONDS) * 1000).toISOString();
    const nowIso = new Date().toISOString();
    const authorizationId = generateId('media');

    const signature = signCloudinaryParams(
      {
        allowed_formats: allowedFormats,
        ...(folderParam ? { folder: folderParam } : {}),
        overwrite,
        public_id: publicId,
        timestamp,
        transformation,
      },
      apiSecret
    );

    const record: MediaAssetRecord = {
      id: authorizationId,
      tenantId: actor.tenantId,
      ownerId: actor.id,
      listingId: scopedListingId ?? null,
      publicId: expectedFullPublicId,
      folder,
      expectedFormat: mimeType === 'image/png' ? 'png' : 'jpg',
      maxSizeBytes: MAX_PHOTO_SIZE_BYTES,
      status: 'authorized',
      expiresAt: signatureExpiresAt,
      attachmentExpiresAt,
      attachedAt: null,
      orphanedAt: null,
      createdAt: nowIso,
    };
    await mediaRepository.createAuthorization(this.db, record);

    return {
      configured: true,
      authorizationId,
      folderMode,
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      cloudName,
      apiKey,
      timestamp,
      signature,
      ...(folderParam ? { folder: folderParam } : {}),
      publicId,
      expectedFullPublicId,
      allowedFormats,
      overwrite,
      transformation,
      maxFileSizeBytes: MAX_PHOTO_SIZE_BYTES,
      expiresAt: signatureExpiresAt,
      signatureExpiresAt,
      attachmentExpiresAt,
    };
  }

  async verifyAndAttachListingPhotos(
    tx: DbExecutor,
    actor: Actor,
    listingId: string,
    photos?: ParkingPhoto[]
  ): Promise<void> {
    if (!photos || photos.length === 0) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (const photo of photos) {
      if (!photo.url) {
        // Legacy Base64 photo
        continue;
      }

      if (!photo.publicId) {
        throw AppError.validation('Cloudinary photo must include a valid publicId.');
      }

      const authRecord = await mediaRepository.findByPublicId(tx, actor.tenantId, photo.publicId);
      if (!authRecord) {
        throw AppError.validation(
          'Cloudinary photo has no valid server upload authorization.',
          [{ field: 'photos', message: 'Upload authorization not found for publicId.' }]
        );
      }

      if (authRecord.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this media asset.');
      }

      if (authRecord.status === 'deleted' || authRecord.status === 'orphaned') {
        throw AppError.validation('Media asset is no longer available for attachment.');
      }

      if (authRecord.listingId && authRecord.listingId !== listingId) {
        throw AppError.validation(
          'Media asset is scoped or already attached to a different listing.',
          [{ field: 'photos', message: 'Cannot reuse asset across different listings.' }]
        );
      }

      if (photo.format) {
        const normalizedFormat = photo.format.toLowerCase() === 'jpeg' ? 'jpg' : photo.format.toLowerCase();
        if (normalizedFormat !== authRecord.expectedFormat) {
          throw AppError.validation(
            'Uploaded asset format does not match authorized format.',
            [{ field: 'photos', message: 'Asset format mismatch.' }]
          );
        }
      }

      if (photo.sizeBytes > authRecord.maxSizeBytes) {
        throw AppError.validation('Uploaded asset exceeds authorized file size.');
      }

      const effectiveAttachmentExpiry = authRecord.attachmentExpiresAt ?? authRecord.expiresAt;
      if (
        authRecord.status === 'authorized' &&
        new Date(effectiveAttachmentExpiry).getTime() < nowMs
      ) {
        throw AppError.validation(
          'Attachment authorization expired. Please re-upload the photo.',
          [{ field: 'photos', message: 'Attachment authorization window expired.' }]
        );
      }

      const attached = await mediaRepository.attachAtomically(tx, {
        tenantId: actor.tenantId,
        publicId: authRecord.publicId,
        ownerId: actor.id,
        listingId,
        attachedAt: nowIso,
        nowIso,
      });

      if (!attached) {
        throw AppError.validation(
          'Media asset could not be attached (already attached, expired, or unauthorized).',
          [{ field: 'photos', message: 'Atomic attachment transition rejected.' }]
        );
      }
    }
  }

  async markListingPhotosOrphaned(
    tx: DbExecutor,
    actor: Actor,
    listingId: string,
    removedPublicIds: string[]
  ): Promise<void> {
    if (removedPublicIds.length === 0) return;
    const nowIso = new Date().toISOString();

    for (const publicId of removedPublicIds) {
      const stillReferenced = await mediaRepository.isPublicIdReferencedInListings(
        tx,
        actor.tenantId,
        publicId
      );
      if (stillReferenced) {
        continue;
      }
      await mediaRepository.markOrphaned(tx, {
        tenantId: actor.tenantId,
        publicId,
        ownerId: actor.id,
        listingId,
        orphanedAt: nowIso,
      });
    }
  }

  async cleanupAbandonedUploads(options: {
    tenantId: string;
    olderThanHours?: number;
    dryRun?: boolean;
  }): Promise<AbandonedMediaCleanupResult> {
    const olderThanHours = options.olderThanHours ?? 24;
    const dryRun = options.dryRun !== false;
    const cutoffIso = new Date(Date.now() - olderThanHours * 60 * 60 * 1000).toISOString();

    const rawCandidates = await mediaRepository.listAbandonedCandidates(
      this.db,
      options.tenantId,
      cutoffIso
    );

    const safeCandidates: Array<{
      id: string;
      publicId: string;
      ownerId: string;
      status: string;
      createdAt: string;
    }> = [];
    let skippedReferencedCount = 0;

    for (const candidate of rawCandidates) {
      const referenced = await mediaRepository.isPublicIdReferencedInListings(
        this.db,
        options.tenantId,
        candidate.publicId
      );
      if (referenced) {
        skippedReferencedCount += 1;
        continue;
      }
      safeCandidates.push({
        id: candidate.id,
        publicId: candidate.publicId,
        ownerId: candidate.ownerId,
        status: candidate.status,
        createdAt: candidate.createdAt,
      });
    }

    if (dryRun) {
      return {
        dryRun: true,
        cutoffIso,
        candidateCount: safeCandidates.length,
        skippedReferencedCount,
        deletedCount: 0,
        failedCount: 0,
        candidates: safeCandidates,
      };
    }

    const cloudName = this.cfg.cloudinaryCloudName?.trim() || '';
    const apiKey = this.cfg.cloudinaryApiKey?.trim() || '';
    const apiSecret = this.cfg.cloudinaryApiSecret?.trim() || '';
    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppError(
        503,
        'Cloudinary credentials are required to execute non-dry-run cleanup.',
        'MEDIA_STORAGE_UNCONFIGURED'
      );
    }

    let deletedCount = 0;
    let failedCount = 0;

    for (const candidate of safeCandidates) {
      // Re-check listing references and asset status immediately before remote deletion
      const stillReferenced = await mediaRepository.isPublicIdReferencedInListings(
        this.db,
        options.tenantId,
        candidate.publicId
      );
      const latestRecord = await mediaRepository.findByPublicId(
        this.db,
        options.tenantId,
        candidate.publicId
      );
      if (
        stillReferenced ||
        !latestRecord ||
        (latestRecord.status !== 'authorized' && latestRecord.status !== 'orphaned')
      ) {
        skippedReferencedCount += 1;
        continue;
      }

      try {
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = signCloudinaryParams(
          { public_id: candidate.publicId, timestamp },
          apiSecret
        );
        const body = new URLSearchParams({
          public_id: candidate.publicId,
          api_key: apiKey,
          timestamp: String(timestamp),
          signature,
        });
        const res = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          }
        );
        if (!res.ok) {
          failedCount += 1;
          continue;
        }
        const json = (await res.json().catch(() => ({}))) as { result?: string };
        if (json.result && json.result !== 'ok' && json.result !== 'not found') {
          failedCount += 1;
          continue;
        }
        const marked = await mediaRepository.markDeleted(
          this.db,
          options.tenantId,
          candidate.publicId
        );
        if (marked) {
          deletedCount += 1;
        } else {
          skippedReferencedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }

    return {
      dryRun: false,
      cutoffIso,
      candidateCount: safeCandidates.length,
      skippedReferencedCount,
      deletedCount,
      failedCount,
      candidates: safeCandidates,
    };
  }
}

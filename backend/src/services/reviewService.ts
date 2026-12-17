import { DatabaseClient } from '../config/database.ts';
import { Actor, ParkingReview } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { reviewRepository } from '../repositories/reviewRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';

export class ReviewService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async listForParking(
    tenantId: string,
    parkingId: string
  ): Promise<{ reviews: ParkingReview[]; averageRating: number; reviewCount: number }> {
    const reviews = await reviewRepository.listByParking(this.db, tenantId, parkingId);
    const reviewCount = reviews.length;
    const averageRating =
      reviewCount > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
        : 0;
    return { reviews, averageRating, reviewCount };
  }

  async createForBooking(
    actor: Actor,
    bookingId: string,
    input: { rating: number; comment: string }
  ): Promise<ParkingReview> {
    if (actor.role !== 'visitor') {
      throw AppError.forbidden('Only Visitor accounts can submit parking reviews.');
    }
    const rating = Math.floor(Number(input.rating));
    const comment = (input.comment || '').trim();
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      throw AppError.validation('Rating must be a whole number between 1 and 5.');
    }
    if (comment.length < 5 || comment.length > 600) {
      throw AppError.validation('Review comment must be between 5 and 600 characters.');
    }

    return this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId);
      if (!booking) {
        throw AppError.notFound('Booking not found.');
      }
      if (booking.visitorId !== actor.id) {
        throw AppError.forbidden('You can only review your own bookings.');
      }
      if (booking.status !== 'accepted' && booking.status !== 'completed') {
        throw AppError.conflict('Only accepted or completed bookings can be reviewed.');
      }

      const existing = await reviewRepository.findByBookingId(tx, actor.tenantId, booking.id);
      if (existing) {
        throw AppError.conflict('You have already submitted a review for this booking.');
      }

      const review: ParkingReview = {
        id: generateId('rev'),
        tenantId: actor.tenantId,
        parkingId: booking.parkingId,
        bookingId: booking.id,
        visitorId: actor.id,
        visitorName: actor.name,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      };

      await reviewRepository.create(tx, review);
      await this.auditService.record(tx, actor, {
        action: 'review.submitted',
        targetType: 'listing',
        targetId: booking.parkingId,
        targetLabel: `${booking.referenceCode} (${rating}★)`,
      });

      return review;
    });
  }
}

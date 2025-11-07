import express from 'express';
import { body, param, query } from 'express-validator';
import {
  createReview,
  getShopReviews,
  updateReview,
  deleteReview,
  uploadReviewImages,
} from '../controllers/reviewController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { requireCustomer } from '../middleware/role.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = express.Router();

// Create review (customer only)
router.post(
  '/:shopId/reviews',
  authenticate,
  requireCustomer,
  uploadReviewImages,
  [
    param('shopId').isMongoId().withMessage('Invalid shop ID'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('text').optional().isLength({ max: 1000 }).withMessage('Review text cannot exceed 1000 characters'),
  ],
  validateRequest,
  createReview
);

// Get reviews for a shop (public)
router.get(
  '/:shopId/reviews',
  optionalAuth,
  [
    param('shopId').isMongoId().withMessage('Invalid shop ID'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sort').optional().isIn(['newest', 'oldest', 'rating', 'helpful']),
  ],
  validateRequest,
  getShopReviews
);

// Update review (owner only)
router.patch(
  '/:shopId/reviews/:reviewId',
  authenticate,
  [
    param('shopId').isMongoId().withMessage('Invalid shop ID'),
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
    body('rating').optional().isInt({ min: 1, max: 5 }),
    body('text').optional().isLength({ max: 1000 }),
  ],
  validateRequest,
  updateReview
);

// Delete review (owner or admin)
router.delete(
  '/:shopId/reviews/:reviewId',
  authenticate,
  [
    param('shopId').isMongoId().withMessage('Invalid shop ID'),
    param('reviewId').isMongoId().withMessage('Invalid review ID'),
  ],
  validateRequest,
  deleteReview
);

export default router;


import Review from '../models/Review.js';
import Shop from '../models/Shop.js';
import { uploadImage, deleteImage } from '../services/storageService.js';
import logger from '../config/logger.js';
import mongoose from 'mongoose';
import multer from 'multer';

// Configure multer for multiple images
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per image
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
}).array('images', 5); // Max 5 images per review

// Create review
export const createReview = async (req, res, next) => {
  try {
    const { shopId } = req.params;
    const { rating, text } = req.body;

    if (!mongoose.Types.ObjectId.isValid(shopId)) {
      return res.status(400).json({ error: 'Invalid shop ID' });
    }

    // Check if shop exists
    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Check if user already reviewed this shop
    const existingReview = await Review.findOne({
      shopId,
      userId: req.userId,
    });

    if (existingReview) {
      return res.status(400).json({ error: 'You have already reviewed this shop' });
    }

    // Upload review images if any
    const reviewImages = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        try {
          const uploadResult = await uploadImage(file.buffer, `reviews/${shopId}`, {
            filename: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.jpg`,
          });
          reviewImages.push({
            url: uploadResult.url,
            uploadedAt: new Date(),
          });
        } catch (error) {
          logger.error('Failed to upload review image:', error);
        }
      }
    }

    // Create review
    const review = await Review.create({
      shopId,
      userId: req.userId,
      rating: parseInt(rating),
      text: text || '',
      images: reviewImages,
    });

    // Populate user info
    await review.populate('userId', 'name email');

    res.status(201).json({
      message: 'Review created successfully',
      review,
    });
  } catch (error) {
    next(error);
  }
};

// Get reviews for a shop
export const getShopReviews = async (req, res, next) => {
  try {
    const { shopId } = req.params;
    const { page = 1, limit = 20, sort = 'newest' } = req.query;

    if (!mongoose.Types.ObjectId.isValid(shopId)) {
      return res.status(400).json({ error: 'Invalid shop ID' });
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build sort object
    let sortObj = {};
    if (sort === 'newest') {
      sortObj = { createdAt: -1 };
    } else if (sort === 'oldest') {
      sortObj = { createdAt: 1 };
    } else if (sort === 'rating') {
      sortObj = { rating: -1 };
    } else if (sort === 'helpful') {
      sortObj = { helpfulCount: -1 };
    }

    const reviews = await Review.find({ shopId })
      .populate('userId', 'name email')
      .sort(sortObj)
      .limit(limitNum)
      .skip(skip);

    const total = await Review.countDocuments({ shopId });

    res.json({
      reviews,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
};

// Update review (owner only)
export const updateReview = async (req, res, next) => {
  try {
    const { shopId, reviewId } = req.params;
    const { rating, text } = req.body;

    const review = await Review.findOne({
      _id: reviewId,
      shopId,
      userId: req.userId,
    });

    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    if (rating !== undefined) review.rating = parseInt(rating);
    if (text !== undefined) review.text = text;

    await review.save();
    await review.populate('userId', 'name email');

    res.json({
      message: 'Review updated successfully',
      review,
    });
  } catch (error) {
    next(error);
  }
};

// Delete review (owner or admin)
export const deleteReview = async (req, res, next) => {
  try {
    const { shopId, reviewId } = req.params;

    const review = await Review.findOne({
      _id: reviewId,
      shopId,
    });

    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    // Check ownership or admin
    if (review.userId.toString() !== req.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Delete review images from S3
    for (const image of review.images) {
      try {
        const urlParts = image.url.split('/');
        const key = urlParts.slice(-3).join('/'); // reviews/{shopId}/{filename}
        await deleteImage(key);
      } catch (error) {
        logger.error(`Failed to delete review image ${image.url}:`, error);
      }
    }

    await Review.findByIdAndDelete(reviewId);

    res.json({ message: 'Review deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// Helper function to upload review images (used as middleware)
export const uploadReviewImages = (req, res, next) => {
  upload(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};


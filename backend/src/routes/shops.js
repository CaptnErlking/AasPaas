import express from 'express';
import multer from 'multer';
import { body, query, param } from 'express-validator';
import {
  uploadShopImage,
  getOcrResult,
  createShop,
  getShops,
  getShopById,
  updateShop,
  deleteShop,
  addShopImage,
  geocodeAddress,
  reverseGeocodeLocation,
} from '../controllers/shopController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { requireVendor } from '../middleware/role.js';
import { validateRequest } from '../middleware/validateRequest.js';

const router = express.Router();

// Middleware to sanitize query parameters - convert empty strings to undefined
const sanitizeQuery = (req, res, next) => {
  if (req.query) {
    Object.keys(req.query).forEach(key => {
      if (req.query[key] === '' || req.query[key] === null) {
        delete req.query[key];
      }
    });
  }
  next();
};

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
});

// Image upload route (vendor only)
router.post(
  '/upload-image',
  authenticate,
  requireVendor,
  upload.single('image'),
  uploadShopImage
);

// Get OCR result
router.get('/ocr-result', getOcrResult);

// Geocode address to get coordinates (public)
router.get(
  '/geocode',
  sanitizeQuery,
  [
    query('address').notEmpty().trim().withMessage('Address is required'),
  ],
  validateRequest,
  geocodeAddress
);

// Reverse geocode location (public)
router.get(
  '/reverse-geocode',
  sanitizeQuery,
  [
    query('lat').notEmpty().isFloat().withMessage('Latitude is required and must be a number'),
    query('lon').notEmpty().isFloat().withMessage('Longitude is required and must be a number'),
  ],
  validateRequest,
  reverseGeocodeLocation
);

// Create shop (vendor only)
router.post(
  '/',
  authenticate,
  requireVendor,
  [
    body('name').trim().notEmpty().withMessage('Shop name is required'),
    body('category').isIn([
      'food',
      'clothing',
      'electronics',
      'services',
      'automotive',
      'beauty',
      'healthcare',
      'education',
      'entertainment',
      'home',
      'other',
    ]).withMessage('Invalid category'),
    body('address').notEmpty().withMessage('Address is required'),
    body('location.coordinates').isArray({ min: 2, max: 2 }).withMessage('Invalid coordinates'),
    body('location.coordinates.*').isFloat().withMessage('Coordinates must be numbers'),
  ],
  validateRequest,
  createShop
);

// Get shops (public, optional auth for personalized results)
router.get(
  '/',
  sanitizeQuery, // Remove empty strings from query params first
  optionalAuth,
  [
    query('lat').optional().isFloat().withMessage('Latitude must be a number'),
    query('lon').optional().isFloat().withMessage('Longitude must be a number'),
    query('q').optional().trim().notEmpty().withMessage('Query must be a non-empty string'),
    query('radius').optional().isFloat({ min: 0.1, max: 100 }).withMessage('Radius must be between 0.1 and 100 km'),
    query('category').optional().isIn([
      'food',
      'clothing',
      'electronics',
      'services',
      'automotive',
      'beauty',
      'healthcare',
      'education',
      'entertainment',
      'home',
      'other',
    ]).withMessage('Invalid category'),
    query('minRating').optional().isFloat({ min: 0, max: 5 }).withMessage('Minimum rating must be between 0 and 5'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('sort').optional().isIn(['proximity', 'rating', 'newest']).withMessage('Sort must be proximity, rating, or newest'),
    query('ownerId').optional().isMongoId().withMessage('Invalid owner ID'),
  ],
  validateRequest,
  getShops
);

// Get shop by ID (public)
router.get(
  '/:shopId',
  optionalAuth,
  [param('shopId').isMongoId().withMessage('Invalid shop ID')],
  validateRequest,
  getShopById
);

// Update shop (owner only)
router.patch(
  '/:shopId',
  authenticate,
  [param('shopId').isMongoId().withMessage('Invalid shop ID')],
  validateRequest,
  updateShop
);

// Delete shop (owner or admin)
router.delete(
  '/:shopId',
  authenticate,
  [param('shopId').isMongoId().withMessage('Invalid shop ID')],
  validateRequest,
  deleteShop
);

// Add image to shop (owner only)
router.post(
  '/:shopId/images',
  authenticate,
  upload.single('image'),
  [param('shopId').isMongoId().withMessage('Invalid shop ID')],
  validateRequest,
  addShopImage
);

export default router;


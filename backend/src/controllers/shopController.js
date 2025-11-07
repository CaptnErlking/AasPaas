import Shop from '../models/Shop.js';
import { uploadImage, moveImage, deleteImage } from '../services/storageService.js';
import { processShopImage } from '../services/ocrService.js';
import { geocodeAddress as geocode, normalizeAddress, reverseGeocode } from '../services/geocodingService.js';
import logger from '../config/logger.js';
import mongoose from 'mongoose';

// Store OCR results temporarily (in production, use Redis or DB)
const ocrResults = new Map();

// Upload shop image and trigger OCR
export const uploadShopImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Image file required' });
    }

    const uploadId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Upload to S3 in pending folder
    const uploadResult = await uploadImage(req.file.buffer, 'pending', {
      filename: `${uploadId}.jpg`,
    });

    // Process OCR in background (for MVP, do it synchronously; in production use queue)
    try {
      const ocrData = await processShopImage(req.file.buffer);
      
      // Store OCR result
      ocrResults.set(uploadId, {
        ...ocrData,
        uploadId,
        imageUrl: uploadResult.url,
        imageKey: uploadResult.key,
        createdAt: new Date(),
      });

      logger.info(`OCR completed for uploadId: ${uploadId}`);
    } catch (ocrError) {
      logger.error('OCR processing error:', ocrError);
      // Continue even if OCR fails
      ocrResults.set(uploadId, {
        uploadId,
        imageUrl: uploadResult.url,
        imageKey: uploadResult.key,
        extractedName: '',
        extractedAddress: '',
        confidence: 0,
        error: ocrError.message,
      });
    }

    res.json({
      uploadId,
      tempUrl: uploadResult.url,
      imageKey: uploadResult.key,
    });
  } catch (error) {
    next(error);
  }
};

// Get OCR result by uploadId
export const getOcrResult = async (req, res, next) => {
  try {
    const { uploadId } = req.query;

    if (!uploadId) {
      return res.status(400).json({ error: 'uploadId required' });
    }

    const result = ocrResults.get(uploadId);

    if (!result) {
      return res.status(404).json({ error: 'OCR result not found' });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
};

// Create shop
export const createShop = async (req, res, next) => {
  try {
    const {
      name,
      description,
      category,
      address,
      location,
      hours,
      phone,
      uploadIds = [], // Array of uploadIds from image uploads
    } = req.body;

    // Validate required fields
    if (!name || !category || !address || !location) {
      return res.status(400).json({ 
        error: 'Name, category, address, and location are required' 
      });
    }

    // Validate location coordinates
    if (!Array.isArray(location.coordinates) || location.coordinates.length !== 2) {
      return res.status(400).json({ 
        error: 'Invalid location coordinates. Must be [longitude, latitude]' 
      });
    }

    // Move images from pending to shop folder
    const shopImages = [];
    for (const uploadId of uploadIds) {
      const ocrResult = ocrResults.get(uploadId);
      if (ocrResult && ocrResult.imageKey) {
        try {
          const movedImage = await moveImage(ocrResult.imageKey, `shops/${req.userId}`);
          shopImages.push({
            url: movedImage.url,
            caption: '',
            uploadedBy: req.userId,
          });
          ocrResults.delete(uploadId); // Clean up
        } catch (error) {
          logger.error(`Failed to move image ${uploadId}:`, error);
        }
      }
    }

    // Get OCR data from first upload if available
    let ocrData = null;
    if (uploadIds.length > 0) {
      const firstOcr = ocrResults.get(uploadIds[0]);
      if (firstOcr) {
        ocrData = {
          extractedName: firstOcr.extractedName || '',
          extractedAddress: firstOcr.extractedAddress || '',
          confidence: firstOcr.confidence || 0,
          processedAt: firstOcr.createdAt || new Date(),
        };
      }
    }

    // Create shop
    const shop = await Shop.create({
      ownerId: req.userId,
      name,
      description,
      category,
      images: shopImages,
      address: {
        raw: address.raw || address,
        street: address.street || '',
        city: address.city || '',
        state: address.state || '',
        postalCode: address.postalCode || '',
        country: address.country || 'India',
      },
      location: {
        type: 'Point',
        coordinates: location.coordinates, // [longitude, latitude]
      },
      hours: hours || [],
      phone,
      status: 'live', // Auto-approve for MVP
      ocrData,
    });

    // Clean up remaining OCR results
    uploadIds.forEach((id) => ocrResults.delete(id));

    res.status(201).json({
      message: 'Shop created successfully',
      shop,
    });
  } catch (error) {
    next(error);
  }
};

// Get shops with geospatial search
export const getShops = async (req, res, next) => {
  try {
    const {
      lat,
      lon,
      q, // Text query for location search
      radius = 10, // km
      category,
      minRating,
      page = 1,
      limit = 20,
      sort = 'proximity', // proximity, rating, newest
      ownerId, // Filter by owner (for vendor's own shops)
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build query
    const query = {};
    
    // If ownerId is provided and user is authenticated, allow filtering by owner
    // Otherwise, only show live shops
    if (ownerId && req.userId && (req.userId.toString() === ownerId || req.user?.role === 'admin')) {
      query.ownerId = new mongoose.Types.ObjectId(ownerId);
      // Don't filter by status for owner's own shops - show all statuses
    } else {
      query.status = 'live';
    }

    // Category filter
    if (category) {
      query.category = category;
    }

    // Rating filter
    if (minRating) {
      query['ratings.avg'] = { $gte: parseFloat(minRating) };
    }

    // Handle text-based search (q parameter)
    let searchLat = lat ? parseFloat(lat) : null;
    let searchLon = lon ? parseFloat(lon) : null;

    // If q (query) is provided but no coordinates, try to geocode it
    if (q && !searchLat && !searchLon) {
      const geocodeResult = await geocodeAddress(q);
      if (geocodeResult.success) {
        searchLat = geocodeResult.latitude;
        searchLon = geocodeResult.longitude;
        logger.info(`Geocoded "${q}" to coordinates: ${searchLat}, ${searchLon}`);
      } else {
        // Geocoding failed or unavailable - do text-based search on shop names/addresses
        logger.info(`Geocoding unavailable for "${q}", falling back to text search`);
        query.$or = [
          { name: { $regex: q, $options: 'i' } },
          { 'address.raw': { $regex: q, $options: 'i' } },
          { 'address.city': { $regex: q, $options: 'i' } },
          { 'address.street': { $regex: q, $options: 'i' } },
        ];
      }
    }

    // Geospatial query (skip if filtering by ownerId)
    let shops;
    if (ownerId && req.userId) {
      // For owner's own shops, skip geospatial query
      shops = await Shop.find(query)
        .limit(limitNum)
        .skip(skip)
        .select('-ocrData')
        .sort({ createdAt: -1 }); // Sort by newest first for owner's shops
    } else if (searchLat && searchLon) {
      const longitude = parseFloat(searchLon);
      const latitude = parseFloat(searchLat);
      const radiusInMeters = parseFloat(radius) * 1000; // Convert km to meters

      // Use MongoDB geospatial query
      shops = await Shop.find({
        ...query,
        location: {
          $nearSphere: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude],
            },
            $maxDistance: radiusInMeters,
          },
        },
      })
        .limit(limitNum)
        .skip(skip)
        .select('-ocrData');

      // Calculate distance for each shop
      shops = shops.map((shop) => {
        const distance = shop.calculateDistance(longitude, latitude);
        return {
          ...shop.toObject(),
          distance: Math.round(distance * 10) / 10, // Round to 1 decimal
        };
      });

      // Sort by distance
      if (sort === 'proximity') {
        shops.sort((a, b) => a.distance - b.distance);
      }
    } else {
      // No location provided, get shops with text search if applicable
      shops = await Shop.find(query)
        .limit(limitNum)
        .skip(skip)
        .select('-ocrData');
    }

    // Additional sorting
    if (sort === 'rating') {
      shops.sort((a, b) => b.ratings.avg - a.ratings.avg);
    } else if (sort === 'newest') {
      shops.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    // Get total count for pagination
    const total = await Shop.countDocuments(query);

    res.json({
      shops,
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

// Get shop by ID
export const getShopById = async (req, res, next) => {
  try {
    const { shopId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(shopId)) {
      return res.status(400).json({ error: 'Invalid shop ID' });
    }

    const shop = await Shop.findById(shopId)
      .populate('ownerId', 'name email')
      .populate('images.uploadedBy', 'name');

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Calculate distance if user location provided
    if (req.query.lat && req.query.lon && shop.location.coordinates) {
      const distance = shop.calculateDistance(
        parseFloat(req.query.lon),
        parseFloat(req.query.lat)
      );
      shop.distance = Math.round(distance * 10) / 10;
    }

    res.json({ shop });
  } catch (error) {
    next(error);
  }
};

// Update shop (owner only)
export const updateShop = async (req, res, next) => {
  try {
    const { shopId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(shopId)) {
      return res.status(400).json({ error: 'Invalid shop ID' });
    }

    const shop = await Shop.findById(shopId);

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Check ownership
    if (shop.ownerId.toString() !== req.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this shop' });
    }

    // Update fields
    const {
      name,
      description,
      category,
      address,
      location,
      hours,
      phone,
      status,
    } = req.body;

    if (name) shop.name = name;
    if (description !== undefined) shop.description = description;
    if (category) shop.category = category;
    if (address) {
      shop.address = {
        ...shop.address,
        ...address,
        raw: address.raw || shop.address.raw,
      };
    }
    if (location) {
      shop.location = {
        type: 'Point',
        coordinates: location.coordinates,
      };
    }
    if (hours) shop.hours = hours;
    if (phone !== undefined) shop.phone = phone;
    if (status && req.user.role === 'admin') shop.status = status;

    await shop.save();

    res.json({
      message: 'Shop updated successfully',
      shop,
    });
  } catch (error) {
    next(error);
  }
};

// Delete shop (owner or admin)
export const deleteShop = async (req, res, next) => {
  try {
    const { shopId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(shopId)) {
      return res.status(400).json({ error: 'Invalid shop ID' });
    }

    const shop = await Shop.findById(shopId);

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Check ownership or admin
    if (shop.ownerId.toString() !== req.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this shop' });
    }

    // Delete images from S3
    for (const image of shop.images) {
      try {
        // Extract key from URL
        const urlParts = image.url.split('/');
        const key = urlParts.slice(-2).join('/'); // shops/{ownerId}/{filename}
        await deleteImage(key);
      } catch (error) {
        logger.error(`Failed to delete image ${image.url}:`, error);
      }
    }

    await Shop.findByIdAndDelete(shopId);

    res.json({ message: 'Shop deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// Add image to existing shop
export const addShopImage = async (req, res, next) => {
  try {
    const { shopId } = req.params;

    if (!req.file) {
      return res.status(400).json({ error: 'Image file required' });
    }

    const shop = await Shop.findById(shopId);

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // Check ownership
    if (shop.ownerId.toString() !== req.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Upload image
    const uploadResult = await uploadImage(req.file.buffer, `shops/${shopId}`, {
      filename: `${Date.now()}.jpg`,
    });

    // Add to shop images
    shop.images.push({
      url: uploadResult.url,
      caption: req.body.caption || '',
      uploadedBy: req.userId,
    });

    await shop.save();

    res.json({
      message: 'Image added successfully',
      image: shop.images[shop.images.length - 1],
    });
  } catch (error) {
    next(error);
  }
};

// Geocode address to get coordinates
export const geocodeAddress = async (req, res, next) => {
  try {
    const { address } = req.query;

    if (!address) {
      return res.status(400).json({ error: 'Address is required' });
    }

    const result = await geocode(address);

    if (!result.success) {
      return res.status(400).json({ 
        error: result.error || 'Failed to geocode address',
        location: null,
      });
    }

    res.json({
      location: {
        latitude: result.latitude,
        longitude: result.longitude,
        formattedAddress: result.formattedAddress || address,
        street: result.street || '',
        city: result.city || '',
        state: result.state || '',
        postalCode: result.postalCode || '',
        country: result.country || 'India',
      },
    });
  } catch (error) {
    next(error);
  }
};

// Reverse geocode coordinates to get address
export const reverseGeocodeLocation = async (req, res, next) => {
  try {
    const { lat, lon } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }

    const latitude = parseFloat(lat);
    const longitude = parseFloat(lon);

    if (isNaN(latitude) || isNaN(longitude)) {
      return res.status(400).json({ error: 'Invalid coordinates' });
    }

    const result = await reverseGeocode(latitude, longitude);

    if (!result.success) {
      // Even if reverse geocoding fails, try to extract city from formatted address
      logger.warn('Reverse geocoding failed, attempting to extract city from coordinates');
      
      // Return a basic response with coordinates as fallback
      return res.json({
        location: {
          formattedAddress: `Location at ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
          city: '',
          state: '',
          country: 'India',
          street: '',
          postalCode: '',
          locality: '',
          displayName: `Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
        },
      });
    }

    // Extract city name - prioritize city, then town, then village, then extract from formatted address
    let cityName = result.city || '';
    
    // If city is empty, try to extract from formatted address
    if (!cityName && result.formattedAddress) {
      const parts = result.formattedAddress.split(',');
      // Usually city is in the middle or near the end of the address
      // Try to find a city-like name (not a number, not too short)
      for (let i = parts.length - 1; i >= 0; i--) {
        const part = parts[i].trim();
        if (part.length > 2 && !/^\d+$/.test(part) && part !== 'India') {
          cityName = part;
          break;
        }
      }
    }
    
    const localityName = result.locality || '';
    
    // Build display name - prioritize city
    const displayName = cityName || localityName || result.formattedAddress?.split(',')[0]?.trim() || 'Your location';
    
    res.json({
      location: {
        formattedAddress: result.formattedAddress || '',
        city: cityName,
        state: result.state || '',
        country: result.country || 'India',
        street: result.street || '',
        postalCode: result.postalCode || '',
        locality: localityName || cityName || '',
        // Display name prioritizing city
        displayName: displayName,
      },
    });
  } catch (error) {
    next(error);
  }
};


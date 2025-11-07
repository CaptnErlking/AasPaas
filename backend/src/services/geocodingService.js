import NodeGeocoder from 'node-geocoder';
import logger from '../config/logger.js';

let geocoder = null;

// Initialize geocoder only if API key is provided
const provider = process.env.GEOCODER_PROVIDER || 'mapbox';
const apiKey = provider === 'mapbox' 
  ? process.env.MAPBOX_TOKEN 
  : process.env.GOOGLE_MAPS_API_KEY;

if (apiKey) {
  try {
    const options = {
      provider: provider === 'mapbox' ? 'mapbox' : 'google',
      apiKey: apiKey,
      formatter: null, // Use default formatter
    };
    
    geocoder = NodeGeocoder(options);
    logger.info(`Geocoding service initialized with provider: ${provider}`);
  } catch (error) {
    logger.warn('Failed to initialize geocoding service (geocoding will be disabled):', error.message);
  }
} else {
  logger.warn('Geocoding service disabled: No API key provided. Set MAPBOX_TOKEN or GOOGLE_MAPS_API_KEY in .env to enable.');
}

/**
 * Geocode an address to get coordinates
 * @param {string} address - Address string
 * @returns {Promise<object>} Geocoded result with coordinates and formatted address
 */
export const geocodeAddress = async (address) => {
  if (!geocoder) {
    logger.warn('Geocoding service not available - returning address without coordinates');
    return {
      success: false,
      error: 'Geocoding service not configured. Please set MAPBOX_TOKEN or GOOGLE_MAPS_API_KEY in .env',
    };
  }

  try {
    const results = await geocoder.geocode(address);

    if (!results || results.length === 0) {
      return {
        success: false,
        error: 'Address not found',
      };
    }

    const result = results[0];

    return {
      success: true,
      latitude: result.latitude,
      longitude: result.longitude,
      formattedAddress: result.formattedAddress || address,
      street: result.streetName || '',
      city: result.city || '',
      state: result.administrativeLevels?.level1long || result.state || '',
      postalCode: result.zipcode || '',
      country: result.country || 'India',
      raw: result,
    };
  } catch (error) {
    logger.error('Geocoding error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
};

/**
 * Reverse geocode using OpenStreetMap Nominatim (free, no API key required)
 * @param {number} latitude - Latitude
 * @param {number} longitude - Longitude
 * @returns {Promise<object>} Reverse geocoded result with address
 */
const reverseGeocodeOSM = async (latitude, longitude) => {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    
    // Use global fetch (available in Node.js 18+)
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'AasPaas-App/1.0', // Required by Nominatim
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    if (!data || !data.address) {
      return {
        success: false,
        error: 'Location not found',
      };
    }

    const address = data.address;
    
    // Extract city name - try multiple fields
    const city = address.city || 
                 address.town || 
                 address.village || 
                 address.municipality ||
                 address.county ||
                 address.state_district ||
                 '';

    // Extract state
    const state = address.state || 
                  address.region || 
                  '';

    // Build formatted address
    const parts = [];
    if (address.road) parts.push(address.road);
    if (address.suburb || address.neighbourhood) parts.push(address.suburb || address.neighbourhood);
    if (city) parts.push(city);
    if (state) parts.push(state);
    if (address.postcode) parts.push(address.postcode);
    
    const formattedAddress = parts.join(', ') || data.display_name || '';

    return {
      success: true,
      formattedAddress,
      street: address.road || address.pedestrian || '',
      city: city,
      state: state,
      postalCode: address.postcode || '',
      country: address.country || 'India',
      locality: address.suburb || address.neighbourhood || city || '',
      raw: data,
    };
  } catch (error) {
    logger.error('OSM reverse geocoding error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
};

/**
 * Reverse geocode coordinates to get address
 * @param {number} latitude - Latitude
 * @param {number} longitude - Longitude
 * @returns {Promise<object>} Reverse geocoded result with address
 */
export const reverseGeocode = async (latitude, longitude) => {
  // Try configured geocoding service first
  if (geocoder) {
    try {
      const results = await geocoder.reverse({ lat: latitude, lon: longitude });

      if (results && results.length > 0) {
        const result = results[0];

        return {
          success: true,
          formattedAddress: result.formattedAddress || '',
          street: result.streetName || '',
          city: result.city || '',
          state: result.administrativeLevels?.level1long || result.state || '',
          postalCode: result.zipcode || '',
          country: result.country || 'India',
          locality: result.locality || result.city || '',
          raw: result,
        };
      }
    } catch (error) {
      logger.warn('Configured geocoding service failed, trying OSM fallback:', error.message);
    }
  }

  // Fallback to OpenStreetMap Nominatim (free, no API key required)
  logger.info('Using OpenStreetMap Nominatim for reverse geocoding');
  return await reverseGeocodeOSM(latitude, longitude);
};

/**
 * Extract and normalize address components from OCR text
 * @param {string} ocrText - OCR extracted text
 * @returns {Promise<object>} Normalized address with coordinates
 */
export const normalizeAddress = async (ocrText) => {
  try {
    // Try to geocode the full text first
    let geocodeResult = await geocodeAddress(ocrText);

    // If that fails, try common address patterns
    if (!geocodeResult.success) {
      // Extract potential address lines
      const lines = ocrText.split('\n').filter((line) => line.trim().length > 0);
      
      // Try last few lines as address
      const addressCandidates = lines.slice(-3).join(', ');
      if (addressCandidates.length > 10) {
        geocodeResult = await geocodeAddress(addressCandidates);
      }
    }

    if (!geocodeResult.success) {
      return {
        success: false,
        rawAddress: ocrText,
        error: geocodeResult.error,
      };
    }

    return {
      success: true,
      rawAddress: ocrText,
      formattedAddress: geocodeResult.formattedAddress,
      street: geocodeResult.street,
      city: geocodeResult.city,
      state: geocodeResult.state,
      postalCode: geocodeResult.postalCode,
      country: geocodeResult.country,
      coordinates: [geocodeResult.longitude, geocodeResult.latitude],
    };
  } catch (error) {
    logger.error('Address normalization error:', error);
    return {
      success: false,
      rawAddress: ocrText,
      error: error.message,
    };
  }
};


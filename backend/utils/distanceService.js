const geolib = require('geolib');
const { formatAddress } = require('../services/geocodingService');

/**
 * Calculate distance between two coordinates using Haversine formula
 * @param {Object} coord1 - First coordinate {latitude, longitude}
 * @param {Object} coord2 - Second coordinate {latitude, longitude}
 * @returns {number} Distance in kilometers
 */
const calculateDistance = (coord1, coord2) => {
  if (!coord1 || !coord2 || !coord1.latitude || !coord1.longitude || !coord2.latitude || !coord2.longitude) {
    return null;
  }

  try {
    const distance = geolib.getDistance(coord1, coord2);
    // Convert meters to kilometers
    return Math.round((distance / 1000) * 10) / 10; // Round to 1 decimal place
  } catch (error) {
    console.error('Error calculating distance:', error);
    return null;
  }
};

/**
 * Simple distance calculation based on location string similarity
 * This is a fallback when coordinates are not available
 * @param {string} location1 - First location string
 * @param {string} location2 - Second location string
 * @returns {number} Estimated distance (0-100 scale)
 */
const calculateLocationSimilarity = (location1, location2) => {
  if (!location1 || !location2) return 50; // Default 50km for unknown locations
  
  const loc1 = location1.toLowerCase().trim();
  const loc2 = location2.toLowerCase().trim();
  
  // If locations are identical, distance is 0
  if (loc1 === loc2) return 0;
  
  // If one location contains the other, distance is 1km
  if (loc1.includes(loc2) || loc2.includes(loc1)) return 1;
  
  // Belgian city distance mapping (approximate real distances)
  const cityDistances = {
    'brussels': {
      'antwerp': 45,
      'ghent': 55,
      'charleroi': 50,
      'liege': 95,
      'bruges': 90,
      'namur': 60,
      'wavre': 25,
      'leuven': 25,
      'mechelen': 25,
      'aalst': 30,
      'kortrijk': 80,
      'hasselt': 70,
      'mons': 55,
      'tournai': 75,
      'ostend': 110
    },
    'wavre': {
      'brussels': 25,
      'namur': 35,
      'charleroi': 30,
      'liege': 70,
      'leuven': 15,
      'mons': 30
    },
    'antwerp': {
      'brussels': 45,
      'ghent': 55,
      'mechelen': 20,
      'leuven': 40,
      'hasselt': 50,
      'bruges': 80
    },
    'ghent': {
      'brussels': 55,
      'antwerp': 55,
      'bruges': 45,
      'kortrijk': 40,
      'aalst': 25,
      'leuven': 40
    }
  };
  
  // Check for exact city matches
  for (const [city1, distances] of Object.entries(cityDistances)) {
    if (loc1.includes(city1)) {
      for (const [city2, distance] of Object.entries(distances)) {
        if (loc2.includes(city2)) {
          return distance;
        }
      }
    }
  }
  
  // If no specific mapping found, use a more reasonable default
  return 30; // Default 30km for different cities
};

/**
 * Convert GeoJSON Point coordinates to latitude/longitude object
 * @param {Array} coordinates - [longitude, latitude] array
 * @returns {Object} {latitude, longitude} object
 */
const convertGeoJSONToLatLng = (coordinates) => {
  if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
    return null;
  }
  
  return {
    latitude: coordinates[1], // GeoJSON stores as [lng, lat]
    longitude: coordinates[0]
  };
};

/**
 * Convert latitude/longitude object to GeoJSON Point coordinates
 * @param {Object} latLng - {latitude, longitude} object
 * @returns {Array} [longitude, latitude] array
 */
const convertLatLngToGeoJSON = (latLng) => {
  if (!latLng || !latLng.latitude || !latLng.longitude) {
    return null;
  }
  
  return [latLng.longitude, latLng.latitude];
};

/**
 * Calculate distance between two users
 * @param {Object} user1 - First user with coordinates and/or location
 * @param {Object} user2 - Second user with coordinates and/or location
 * @returns {number} Distance in kilometers (or similarity score if no coordinates)
 */
const calculateUserDistance = (user1, user2) => {
  // First try to use coordinates if available and valid (not [0,0])
  if (user1.coordinates && user2.coordinates && 
      user1.coordinates.coordinates && user2.coordinates.coordinates) {
    
    const coord1 = convertGeoJSONToLatLng(user1.coordinates.coordinates);
    const coord2 = convertGeoJSONToLatLng(user2.coordinates.coordinates);

    // Check if coordinates are valid (not [0,0])
    if (coord1 && coord2 && 
        !(coord1.latitude === 0 && coord1.longitude === 0) &&
        !(coord2.latitude === 0 && coord2.longitude === 0)) {
      return calculateDistance(coord1, coord2);
    }
  }

  // Use address-based distance calculation
  const address1 = formatAddress(user1.address) || user1.location || '';
  const address2 = formatAddress(user2.address) || user2.location || '';
  
  if (address1 && address2) {
    // If both users are in the same city, return a small distance
    if (user1.address?.city && user2.address?.city && 
        user1.address.city.toLowerCase() === user2.address.city.toLowerCase()) {
      return 1; // 1 km for same city
    }
    
    // Use location similarity for different cities
    return calculateLocationSimilarity(address1, address2);
  }

  return null;
};

/**
 * Sort providers by distance with favorites prioritized
 * @param {Array} providers - Array of provider objects
 * @param {Object} owner - Owner user object
 * @param {Array} favoriteProviderIds - Array of favorite provider IDs
 * @returns {Array} Sorted providers with distance information
 */
const sortProvidersByDistance = (providers, owner, favoriteProviderIds = []) => {
  if (!owner || !owner.coordinates) {
    return providers.map(provider => ({
      ...provider.toObject(),
      distance: null,
      isFavorite: false
    }));
  }

  const providersWithDistance = providers.map(provider => {
    const distance = calculateUserDistance(owner, provider);
    const isFavorite = favoriteProviderIds.includes(provider._id.toString());
    
    return {
      ...provider.toObject(),
      distance,
      isFavorite
    };
  });

  // Sort by distance (null distances last), then by favorite status
  return providersWithDistance.sort((a, b) => {
    // If both have distances, sort by distance
    if (a.distance !== null && b.distance !== null) {
      if (a.distance === b.distance) {
        // If same distance, prioritize favorites
        if (a.isFavorite && !b.isFavorite) return -1;
        if (!a.isFavorite && b.isFavorite) return 1;
        return 0; // Random order for same distance and favorite status
      }
      return a.distance - b.distance;
    }
    
    // If only one has distance, prioritize the one with distance
    if (a.distance !== null && b.distance === null) return -1;
    if (a.distance === null && b.distance !== null) return 1;
    
    // If neither has distance, prioritize favorites
    if (a.isFavorite && !b.isFavorite) return -1;
    if (!a.isFavorite && b.isFavorite) return 1;
    
    return 0;
  });
};

/**
 * Format distance for display
 * @param {number} distance - Distance in kilometers or similarity score
 * @param {boolean} isSimilarity - Whether this is a similarity score (0-100)
 * @returns {string} Formatted distance string
 */
const formatDistance = (distance, isSimilarity = false) => {
  if (distance === null || distance === undefined) {
    return 'Distance unknown';
  }
  
  if (isSimilarity) {
    if (distance === 0) return 'Same area';
    if (distance <= 5) return 'Very close';
    if (distance <= 20) return 'Close';
    if (distance <= 50) return 'Nearby';
    return 'Far';
  }
  
  if (distance < 1) {
    return `${Math.round(distance * 1000)}m`;
  }
  
  return `${distance}km`;
};

module.exports = {
  calculateDistance,
  calculateLocationSimilarity,
  calculateUserDistance,
  convertGeoJSONToLatLng,
  convertLatLngToGeoJSON,
  sortProvidersByDistance,
  formatDistance
};

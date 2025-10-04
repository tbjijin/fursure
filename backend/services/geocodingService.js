const NodeGeocoder = require('node-geocoder');

// Configure geocoder for Belgium
const options = {
  provider: 'openstreetmap', // Free provider
  httpAdapter: 'https',
  formatter: null
};

const geocoder = NodeGeocoder(options);

/**
 * Geocode an address to get coordinates
 * @param {Object} address - Address object with street, houseNumber, box, postalCode, city, country
 * @returns {Object} {latitude, longitude} or null if geocoding fails
 */
const geocodeAddress = async (address) => {
  try {
    if (!address || !address.city) {
      console.log('Geocoding failed: City is required');
      return null;
    }

    // Build address string with better formatting
    let addressString = '';
    
    if (address.street) {
      addressString += address.street;
      if (address.houseNumber) {
        addressString += ` ${address.houseNumber}`;
      }
      if (address.box) {
        addressString += ` box ${address.box}`;
      }
      addressString += ', ';
    }
    
    if (address.postalCode) {
      addressString += `${address.postalCode} `;
    }
    
    addressString += address.city;
    
    if (address.country && address.country !== 'Belgium') {
      addressString += `, ${address.country}`;
    }

    console.log('Geocoding address:', addressString);

    const results = await geocoder.geocode(addressString);
    
    if (results && results.length > 0) {
      const result = results[0];
      
      // Validate coordinates
      if (result.latitude && result.longitude && 
          !isNaN(result.latitude) && !isNaN(result.longitude) &&
          result.latitude >= -90 && result.latitude <= 90 &&
          result.longitude >= -180 && result.longitude <= 180) {
        
        console.log('Geocoding successful:', {
          address: addressString,
          lat: result.latitude,
          lng: result.longitude
        });
        
        return {
          latitude: result.latitude,
          longitude: result.longitude,
          formattedAddress: result.formattedAddress
        };
      } else {
        console.log('Invalid coordinates received:', result);
        return null;
      }
    }

    console.log('No geocoding results found for:', addressString);
    return null;
  } catch (error) {
    console.error('Geocoding error:', error);
    return null;
  }
};

/**
 * Reverse geocode coordinates to get address
 * @param {number} latitude - Latitude
 * @param {number} longitude - Longitude
 * @returns {Object} Address object or null if reverse geocoding fails
 */
const reverseGeocode = async (latitude, longitude) => {
  try {
    const results = await geocoder.reverse({ lat: latitude, lon: longitude });
    
    if (results && results.length > 0) {
      const result = results[0];
      return {
        street: result.streetName || '',
        houseNumber: result.streetNumber || '',
        postalCode: result.zipcode || '',
        city: result.city || '',
        country: result.country || 'Belgium',
        formattedAddress: result.formattedAddress
      };
    }

    return null;
  } catch (error) {
    console.error('Reverse geocoding error:', error);
    return null;
  }
};

/**
 * Update user coordinates based on address
 * @param {Object} user - User object with address
 * @returns {Object} Updated user with coordinates
 */
const updateUserCoordinates = async (user) => {
  try {
    if (!user.address || !user.address.city) {
      console.log('Cannot update coordinates: No address or city provided');
      return user;
    }

    const geocoded = await geocodeAddress(user.address);
    
    if (geocoded) {
      user.coordinates = {
        type: 'Point',
        coordinates: [geocoded.longitude, geocoded.latitude]
      };
      console.log('Updated coordinates for user:', user._id, geocoded);
    } else {
      console.log('Failed to geocode address for user:', user._id);
    }

    return user;
  } catch (error) {
    console.error('Error updating user coordinates:', error);
    return user;
  }
};

/**
 * Format address for display
 * @param {Object} address - Address object
 * @returns {string} Formatted address string
 */
const formatAddress = (address) => {
  if (!address) return '';
  
  let formatted = '';
  
  if (address.street) {
    formatted += address.street;
    if (address.houseNumber) {
      formatted += ` ${address.houseNumber}`;
    }
    if (address.box) {
      formatted += ` box ${address.box}`;
    }
    formatted += ', ';
  }
  
  if (address.postalCode) {
    formatted += `${address.postalCode} `;
  }
  
  if (address.city) {
    formatted += address.city;
  }
  
  if (address.country && address.country !== 'Belgium') {
    formatted += `, ${address.country}`;
  }
  
  return formatted.trim();
};

module.exports = {
  geocodeAddress,
  reverseGeocode,
  updateUserCoordinates,
  formatAddress
};

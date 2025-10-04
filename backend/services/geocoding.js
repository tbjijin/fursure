const axios = require('axios');

const GEOCODING_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
const GEOCODING_BASE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';

const geocodeAddress = async (address) => {
    try {
        const response = await axios.get(GEOCODING_BASE_URL, {
            params: {
                address: address,
                key: GEOCODING_API_KEY
            }
        });

        if (response.data.status === 'OK' && response.data.results.length > 0) {
            const location = response.data.results[0].geometry.location;
            return {
                success: true,
                coordinates: [location.lng, location.lat], // MongoDB expects [longitude, latitude]
                formattedAddress: response.data.results[0].formatted_address
            };
        }

        return {
            success: false,
            error: 'No results found for this address'
        };
    } catch (error) {
        console.error('Geocoding error:', error);
        return {
            success: false,
            error: 'Failed to geocode address'
        };
    }
};

const calculateDistance = (coords1, coords2) => {
    const [lon1, lat1] = coords1;
    const [lon2, lat2] = coords2;
    
    const R = 6371; // Earth's radius in kilometers
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * 
              Math.sin(dLon/2) * Math.sin(dLon/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c;
    
    return Math.round(distance * 10) / 10; // Round to 1 decimal place
};

const toRad = (degrees) => {
    return degrees * Math.PI / 180;
};

module.exports = {
    geocodeAddress,
    calculateDistance
};

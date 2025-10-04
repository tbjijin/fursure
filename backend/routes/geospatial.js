const express = require('express');
const router = express.Router();
const User = require('../models/User');

/**
 * @route   GET /api/geospatial/providers/search
 * @desc    Search providers using geospatial queries
 * @access  Public
 */
router.get('/providers/search', async (req, res) => {
  try {
    const {
      ownerLng,
      ownerLat,
      serviceType,
      date,
      maxDistance = 50000, // Default 50km radius
      limit = 20,
      page = 1
    } = req.query;

    // Validate required parameters
    if (!ownerLng || !ownerLat) {
      return res.status(400).json({
        success: false,
        message: 'Owner coordinates (ownerLng, ownerLat) are required'
      });
    }

    // Validate coordinates
    const lng = parseFloat(ownerLng);
    const lat = parseFloat(ownerLat);
    
    if (isNaN(lng) || isNaN(lat) || 
        lng < -180 || lng > 180 || 
        lat < -90 || lat > 90) {
      return res.status(400).json({
        success: false,
        message: 'Invalid coordinates provided'
      });
    }

    // Build aggregation pipeline
    const pipeline = [];

    // $geoNear stage - must be first in aggregation pipeline
    pipeline.push({
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [lng, lat]
        },
        distanceField: 'distance',
        spherical: true,
        maxDistance: parseInt(maxDistance), // in meters
        query: {
          role: 'provider',
          isActive: true
        }
      }
    });

    // Filter by service type if provided
    if (serviceType) {
      pipeline.push({
        $match: {
          'services': {
            $elemMatch: {
              type: serviceType,
              isAvailable: true
            }
          }
        }
      });
    }

    // Filter by date if provided
    if (date) {
      const searchDate = new Date(date);
      const dayName = searchDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      
      pipeline.push({
        $match: {
          [`workingHours.${dayName}.isAvailable`]: true
        }
      });
    }

    // Add pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    pipeline.push({ $skip: skip });
    pipeline.push({ $limit: parseInt(limit) });

    // Project only necessary fields
    pipeline.push({
      $project: {
        name: 1,
        bio: 1,
        experience: 1,
        profileImage: 1,
        rating: 1,
        totalReviews: 1,
        services: 1,
        specializations: 1,
        location: 1,
        address: 1,
        coordinates: 1,
        distance: 1,
        isActive: 1,
        createdAt: 1
      }
    });

    // Execute aggregation
    const providers = await User.aggregate(pipeline);

    // Format distance and add additional fields
    const formattedProviders = providers.map(provider => ({
      ...provider,
      distanceFormatted: formatDistance(provider.distance / 1000), // Convert meters to km
      isFavorite: false // This would need to be calculated separately if needed
    }));

    // Get total count for pagination
    const countPipeline = pipeline.slice(0, -2); // Remove skip and limit
    countPipeline.push({ $count: 'total' });
    const countResult = await User.aggregate(countPipeline);
    const total = countResult.length > 0 ? countResult[0].total : 0;

    res.json({
      success: true,
      providers: formattedProviders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      },
      searchParams: {
        ownerLng: lng,
        ownerLat: lat,
        maxDistance: parseInt(maxDistance),
        serviceType: serviceType || null,
        date: date || null
      }
    });

  } catch (error) {
    console.error('Geospatial search error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during geospatial search',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/geospatial/providers/nearby
 * @desc    Get nearby providers within radius
 * @access  Public
 */
router.get('/providers/nearby', async (req, res) => {
  try {
    const {
      ownerLng,
      ownerLat,
      radius = 10000, // Default 10km radius
      limit = 10
    } = req.query;

    if (!ownerLng || !ownerLat) {
      return res.status(400).json({
        success: false,
        message: 'Owner coordinates (ownerLng, ownerLat) are required'
      });
    }

    const lng = parseFloat(ownerLng);
    const lat = parseFloat(ownerLat);

    const providers = await User.aggregate([
      {
        $geoNear: {
          near: {
            type: 'Point',
            coordinates: [lng, lat]
          },
          distanceField: 'distance',
          spherical: true,
          maxDistance: parseInt(radius),
          query: {
            role: 'provider',
            isActive: true
          }
        }
      },
      {
        $limit: parseInt(limit)
      },
      {
        $project: {
          name: 1,
          bio: 1,
          profileImage: 1,
          location: 1,
          address: 1,
          distance: 1
        }
      }
    ]);

    const formattedProviders = providers.map(provider => ({
      ...provider,
      distanceFormatted: formatDistance(provider.distance / 1000)
    }));

    res.json({
      success: true,
      providers: formattedProviders,
      searchParams: {
        ownerLng: lng,
        ownerLat: lat,
        radius: parseInt(radius)
      }
    });

  } catch (error) {
    console.error('Nearby providers error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during nearby search',
      error: error.message
    });
  }
});

/**
 * Format distance for display
 * @param {number} distanceKm - Distance in kilometers
 * @returns {string} Formatted distance string
 */
function formatDistance(distanceKm) {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)}m`;
  } else if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)}km`;
  } else {
    return `${Math.round(distanceKm)}km`;
  }
}

module.exports = router;

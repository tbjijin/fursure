const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { sortProvidersByDistance, formatDistance } = require('../utils/distanceService');

// Get available providers with filters
router.get('/providers', async (req, res) => {
  try {
    const { 
      service, 
      location, 
      dateFrom, 
      dateTo, 
      minPrice, 
      maxPrice, 
      specialization,
      page = 1,
      limit = 10,
      ownerId
    } = req.query;

    let filter = { role: 'provider', isActive: true };

    // Service type filter
    if (service) {
      filter['services'] = {
        $elemMatch: {
          type: service,
          isAvailable: true
        }
      };
    }

    // Location filter
    if (location) {
      filter.location = new RegExp(location, 'i');
    }

    // Price range filter
    if (minPrice || maxPrice) {
      if (!filter.services) {
        filter.services = { $elemMatch: {} };
      }
      if (minPrice) filter.services.$elemMatch.price = { ...filter.services.$elemMatch.price, $gte: parseFloat(minPrice) };
      if (maxPrice) filter.services.$elemMatch.price = { ...filter.services.$elemMatch.price, $lte: parseFloat(maxPrice) };
    }

    // Specialization filter
    if (specialization) {
      filter.specializations = specialization;
    }

    // Date range filter
    if (dateFrom && dateTo) {
      const startDate = new Date(dateFrom);
      const endDate = new Date(dateTo);
      
      // Get the day names for the date range
      const days = [];
      let currentDate = new Date(startDate);
      while (currentDate <= endDate) {
        const dayName = currentDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        days.push(dayName);
        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Filter providers who work on these days
      const dayFilters = days.map(day => ({
        [`workingHours.${day}.isAvailable`]: true
      }));

      filter.$or = dayFilters;

      // Also check if they don't have any fully booked slots in this period
      filter['availability'] = {
        $not: {
          $elemMatch: {
            date: { $gte: startDate, $lte: endDate },
            isFullyBooked: true
          }
        }
      };
    }

    console.log('Provider search filters:', JSON.stringify(filter, null, 2));

    // Get owner information for distance calculation
    let owner = null;
    let favoriteProviderIds = [];
    
    if (ownerId) {
      try {
        owner = await User.findById(ownerId).select('coordinates location address favoriteProviders');
        if (owner && owner.favoriteProviders) {
          favoriteProviderIds = owner.favoriteProviders.map(id => id.toString());
        }
      } catch (error) {
        console.error('Error fetching owner for distance calculation:', error);
      }
    }

    // Execute query without pagination first to calculate distances
    const allProviders = await User.find(filter)
      .select('-password -__v -email -phone');

    // Calculate distances and sort providers
    let sortedProviders = allProviders;
    if (owner) {
      sortedProviders = sortProvidersByDistance(allProviders, owner, favoriteProviderIds);
    } else {
      // Convert to plain objects if no owner (no distance calculation)
      sortedProviders = allProviders.map(provider => provider.toObject());
    }

    // Apply pagination after sorting
    const skip = (page - 1) * limit;
    const providers = sortedProviders.slice(skip, skip + parseInt(limit));

    // Add formatted distance to each provider
    const providersWithDistance = providers.map(provider => ({
      ...provider,
      distanceFormatted: formatDistance(provider.distance, provider.distance > 100),
      isFavorite: provider.isFavorite || false
    }));

    // Get total count for pagination
    const total = allProviders.length;

    console.log(`Found ${providers.length} providers (${total} total)`);

    res.json({
      success: true,
      providers: providersWithDistance,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching providers:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching providers'
    });
  }
});

// Get provider details
router.get('/providers/:id', async (req, res) => {
  try {
    const provider = await User.findById(req.params.id)
      .select('-password -__v -email -phone');

    if (!provider || provider.role !== 'provider') {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }

    res.json({
      success: true,
      provider
    });
  } catch (error) {
    console.error('Error fetching provider details:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching provider details'
    });
  }
});

module.exports = router;
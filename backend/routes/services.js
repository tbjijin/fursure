const express = require('express');
const router = express.Router();
const User = require('../models/User');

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
      limit = 10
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

    // Execute query with pagination
    const skip = (page - 1) * limit;
    const providers = await User.find(filter)
      .select('-password -__v -email -phone')
      .sort({ lastActive: -1, rating: -1 })
      .skip(skip)
      .limit(limit);

    // Get total count for pagination
    const total = await User.countDocuments(filter);

    console.log(`Found ${providers.length} providers`);

    res.json({
      success: true,
      providers,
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
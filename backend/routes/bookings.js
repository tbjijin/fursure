const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Booking = require('../models/Booking');
const User = require('../models/User');

// Create a new booking
router.post('/', auth, async (req, res) => {
  try {
    const { providerId, date, time, service, petDetails, notes } = req.body;

    // Validate provider exists and is active
    const provider = await User.findOne({ _id: providerId, role: 'provider', isActive: true });
    if (!provider) {
      return res.status(404).json({
        success: false,
        message: 'Provider not found or is not active'
      });
    }

    // Find the service details
    const serviceDetails = provider.services.find(s => s.type === service);
    if (!serviceDetails) {
      return res.status(400).json({
        success: false,
        message: 'Service not found for this provider'
      });
    }

    // Check if slot is available
    const existingBooking = await Booking.findOne({
      provider: providerId,
      date: new Date(date),
      time: time,
      status: { $nin: ['cancelled'] }
    });

    if (existingBooking) {
      return res.status(400).json({
        success: false,
        message: 'This time slot is already booked'
      });
    }

    // Create booking
    const booking = new Booking({
      owner: req.user.id,
      provider: providerId,
      date: new Date(date),
      time,
      service,
      serviceDetails: {
        type: serviceDetails.type,
        price: serviceDetails.price,
        priceUnit: serviceDetails.priceUnit,
        description: serviceDetails.description
      },
      petDetails: petDetails || {},
      notes: notes || '',
      totalPrice: serviceDetails.price,
      status: 'pending'
    });

    await booking.save();

    // Update provider's availability
    const bookingDate = new Date(date);
    
    // Ensure availability is an array
    if (!Array.isArray(provider.availability)) {
      provider.availability = [];
    }
    
    // Add to provider's availability array
    const availabilityEntry = {
      date: bookingDate,
      slots: [{
        time: time,
        isBooked: true,
        bookingId: booking._id
      }]
    };

    // Check if there's already an entry for this date
    const existingAvailability = provider.availability.find(
      a => a.date.toDateString() === bookingDate.toDateString()
    );

    if (existingAvailability) {
      // Add slot to existing entry
      existingAvailability.slots.push({
        time: time,
        isBooked: true,
        bookingId: booking._id
      });
    } else {
      // Create new entry
      provider.availability.push(availabilityEntry);
    }

    await provider.save();

    // Populate the booking with user details
    const populatedBooking = await Booking.findById(booking._id)
      .populate('owner', 'name profileImage')
      .populate('provider', 'name profileImage');

    res.json({
      success: true,
      message: 'Booking created successfully',
      booking: populatedBooking
    });
  } catch (error) {
    console.error('Create booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating booking'
    });
  }
});

// Get user's bookings (as owner or provider)
router.get('/', auth, async (req, res) => {
  try {
    const { role } = req.query;
    let query;

    if (role === 'provider') {
      query = { provider: req.user.id };
    } else {
      query = { owner: req.user.id };
    }

    const bookings = await Booking.find(query)
      .populate('owner', '_id name profileImage')
      .populate('provider', '_id name profileImage')
      .sort({ date: 1, time: 1 });

    res.json({
      success: true,
      bookings
    });
  } catch (error) {
    console.error('Get bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching bookings'
    });
  }
});

// Update booking status
router.put('/:id', auth, async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Allow both owner and provider to update status, but with different permissions
    const isOwner = booking.owner.toString() === req.user.id;
    const isProvider = booking.provider.toString() === req.user.id;
    
    if (!isOwner && !isProvider) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this booking'
      });
    }
    
    // Owners can only mark as completed, providers can change any status
    if (isOwner && status !== 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Owners can only mark bookings as completed'
      });
    }

    // Update only the status field to avoid validation issues
    const updatedBooking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status: status },
      { new: true, runValidators: false }
    );

    res.json({
      success: true,
      message: 'Booking updated successfully',
      booking: updatedBooking
    });
  } catch (error) {
    console.error('Update booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating booking'
    });
  }
});

// @route   GET /api/bookings/statistics/:providerId
// @desc    Get provider statistics
// @access  Private
router.get('/statistics/:providerId', auth, async (req, res) => {
  try {
    const { providerId } = req.params;

    // Get total bookings for this provider
    const totalBookings = await Booking.countDocuments({
      provider: providerId,
      status: { $nin: ['cancelled'] }
    });

    // Get completed bookings
    const completedBookings = await Booking.countDocuments({
      provider: providerId,
      status: 'completed'
    });

    // Get unique customers (owners) who have booked with this provider
    const uniqueCustomers = await Booking.distinct('owner', {
      provider: providerId,
      status: { $nin: ['cancelled'] }
    });

    // Get repeat customers (customers with more than 1 booking)
    const customerBookingCounts = await Booking.aggregate([
      {
        $match: {
          provider: providerId,
          status: { $nin: ['cancelled'] }
        }
      },
      {
        $group: {
          _id: '$owner',
          bookingCount: { $sum: 1 }
        }
      },
      {
        $match: {
          bookingCount: { $gt: 1 }
        }
      }
    ]);

    const repeatCustomers = customerBookingCounts.length;

    // Get average rating from completed bookings (if we had a rating system)
    // For now, we'll use the provider's overall rating
    const provider = await User.findById(providerId).select('rating totalReviews');
    const averageRating = provider?.rating || 0;
    const totalReviews = provider?.totalReviews || 0;

    // Get recent bookings (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentBookings = await Booking.countDocuments({
      provider: providerId,
      date: { $gte: thirtyDaysAgo },
      status: { $nin: ['cancelled'] }
    });

    // Get most popular service
    const popularService = await Booking.aggregate([
      {
        $match: {
          provider: providerId,
          status: { $nin: ['cancelled'] }
        }
      },
      {
        $group: {
          _id: '$service',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 1
      }
    ]);

    const statistics = {
      totalBookings,
      completedBookings,
      uniqueCustomers: uniqueCustomers.length,
      repeatCustomers,
      averageRating,
      totalReviews,
      recentBookings,
      mostPopularService: popularService.length > 0 ? popularService[0]._id : null,
      completionRate: totalBookings > 0 ? Math.round((completedBookings / totalBookings) * 100) : 0
    };

    res.json({
      success: true,
      statistics
    });
  } catch (error) {
    console.error('Get provider statistics error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching provider statistics'
    });
  }
});

module.exports = router;

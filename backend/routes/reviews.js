const express = require('express');
const mongoose = require('mongoose');
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/reviews
// @desc    Create a review for a completed booking
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { bookingId, rating, review, isFavorite } = req.body;

    // Validate required fields
    if (!bookingId || !rating || !review) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID, rating, and review are required'
      });
    }

    // Validate rating
    if (rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 1 and 5'
      });
    }

    // Find the booking
    const booking = await Booking.findById(bookingId)
      .populate('provider', 'name profileImage')
      .populate('owner', 'name profileImage');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is the owner of this booking
    if (booking.owner._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to review this booking'
      });
    }

    // Check if booking is completed
    if (booking.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Can only review completed bookings'
      });
    }

    // Check if review already exists
    const existingReview = await Review.findOne({ booking: bookingId });
    if (existingReview) {
      return res.status(400).json({
        success: false,
        message: 'Review already exists for this booking'
      });
    }

    // Create the review
    const newReview = new Review({
      booking: bookingId,
      provider: booking.provider._id,
      owner: req.user.id,
      rating: parseInt(rating),
      review: review.trim(),
      isFavorite: isFavorite || false
    });

    await newReview.save();

    // If marked as favorite, add to user's favorites
    if (isFavorite) {
      const owner = await User.findById(req.user.id);
      if (!owner.favoriteProviders.includes(booking.provider._id)) {
        await User.findByIdAndUpdate(req.user.id, {
          $push: { favoriteProviders: booking.provider._id }
        });
        
        // Increment favorite count for provider
        await User.findByIdAndUpdate(booking.provider._id, {
          $inc: { favoriteCount: 1 }
        });
      }
    }

    // Populate the review with user details
    const populatedReview = await Review.findById(newReview._id)
      .populate('owner', 'name profileImage')
      .populate('provider', 'name profileImage');

    res.json({
      success: true,
      message: 'Review submitted successfully',
      review: populatedReview
    });
  } catch (error) {
    console.error('Create review error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating review'
    });
  }
});

// @route   GET /api/reviews/provider/:providerId
// @desc    Get all reviews for a provider
// @access  Public
router.get('/provider/:providerId', async (req, res) => {
  try {
    const { providerId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(providerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid provider ID format'
      });
    }

    const reviews = await Review.find({ 
      provider: providerId, 
      isVisible: true 
    })
      .populate('owner', 'name profileImage')
      .populate('booking', 'date timeSlot serviceDetails')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const totalReviews = await Review.countDocuments({ 
      provider: providerId, 
      isVisible: true 
    });

    // Get provider's average rating
    const provider = await User.findById(providerId).select('rating totalReviews');

    res.json({
      success: true,
      reviews,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalReviews / limit),
        totalReviews
      },
      providerStats: {
        averageRating: provider?.rating || 0,
        totalReviews: provider?.totalReviews || 0
      }
    });
  } catch (error) {
    console.error('Get provider reviews error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching reviews'
    });
  }
});

// @route   GET /api/reviews/booking/:bookingId
// @desc    Get review for a specific booking
// @access  Private
router.get('/booking/:bookingId', auth, async (req, res) => {
  try {
    const { bookingId } = req.params;

    const review = await Review.findOne({ booking: bookingId })
      .populate('owner', 'name profileImage')
      .populate('provider', 'name profileImage');

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user is authorized to view this review
    if (review.owner._id.toString() !== req.user.id && review.provider._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this review'
      });
    }

    res.json({
      success: true,
      review
    });
  } catch (error) {
    console.error('Get booking review error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching review'
    });
  }
});

// @route   PUT /api/reviews/:reviewId
// @desc    Update a review
// @access  Private
router.put('/:reviewId', auth, async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { rating, review } = req.body;

    const existingReview = await Review.findById(reviewId);
    if (!existingReview) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user is the owner of this review
    if (existingReview.owner.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this review'
      });
    }

    // Update the review
    if (rating !== undefined) {
      if (rating < 1 || rating > 5) {
        return res.status(400).json({
          success: false,
          message: 'Rating must be between 1 and 5'
        });
      }
      existingReview.rating = parseInt(rating);
    }

    if (review !== undefined) {
      existingReview.review = review.trim();
    }

    await existingReview.save();

    // Populate the updated review
    const updatedReview = await Review.findById(reviewId)
      .populate('owner', 'name profileImage')
      .populate('provider', 'name profileImage');

    res.json({
      success: true,
      message: 'Review updated successfully',
      review: updatedReview
    });
  } catch (error) {
    console.error('Update review error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating review'
    });
  }
});

// @route   DELETE /api/reviews/:reviewId
// @desc    Delete a review
// @access  Private
router.delete('/:reviewId', auth, async (req, res) => {
  try {
    const { reviewId } = req.params;

    const review = await Review.findById(reviewId);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user is the owner of this review
    if (review.owner.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this review'
      });
    }

    await Review.findByIdAndDelete(reviewId);

    res.json({
      success: true,
      message: 'Review deleted successfully'
    });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting review'
    });
  }
});

module.exports = router;


const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
    unique: true // One review per booking
  },
  provider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  review: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500
  },
  isFavorite: {
    type: Boolean,
    default: false
  },
  isVisible: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for efficient querying
reviewSchema.index({ provider: 1, createdAt: -1 });
reviewSchema.index({ booking: 1 });

// Calculate average rating for provider
reviewSchema.statics.calculateAverageRating = async function(providerId) {
  const result = await this.aggregate([
    { $match: { provider: providerId, isVisible: true } },
    {
      $group: {
        _id: null,
        averageRating: { $avg: '$rating' },
        totalReviews: { $sum: 1 }
      }
    }
  ]);

  if (result.length > 0) {
    const { averageRating, totalReviews } = result[0];
    
    // Update provider's rating
    const User = mongoose.model('User');
    await User.findByIdAndUpdate(providerId, {
      rating: Math.round(averageRating * 10) / 10, // Round to 1 decimal place
      totalReviews: totalReviews
    });
  }
};

// Update provider rating when review is saved
reviewSchema.post('save', async function() {
  await this.constructor.calculateAverageRating(this.provider);
});

// Update provider rating when review is deleted
reviewSchema.post('deleteOne', { document: true, query: false }, async function() {
  await this.constructor.calculateAverageRating(this.provider);
});

module.exports = mongoose.model('Review', reviewSchema);


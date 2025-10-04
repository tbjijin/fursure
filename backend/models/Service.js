const mongoose = require('mongoose');

const ServiceSchema = new mongoose.Schema({
    provider: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    title: { 
        type: String, 
        required: true,
        trim: true,
        maxlength: 100
    },
    description: { 
        type: String, 
        required: true,
        maxlength: 1000
    },
    category: { 
        type: String, 
        enum: ['walking', 'sitting', 'grooming', 'training', 'veterinary'],
        required: true 
    },
    price: { 
        type: Number, 
        required: true,
        min: 0
    },
    priceType: {
        type: String,
        enum: ['hour', 'day', 'visit', 'session'],
        default: 'hour'
    },
    duration: { 
        type: String,
        trim: true
    },
    location: { 
        type: String, 
        required: true,
        trim: true
    },
    images: [{ 
        type: String 
    }],
    availability: [{
        day: {
            type: String,
            enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        },
        startTime: String,
        endTime: String,
        available: {
            type: Boolean,
            default: true
        }
    }],
    rating: { 
        type: Number, 
        default: 0,
        min: 0,
        max: 5
    },
    totalReviews: {
        type: Number,
        default: 0
    },
    reviews: [{
        user: { 
            type: mongoose.Schema.Types.ObjectId, 
            ref: 'User' 
        },
        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5
        },
        comment: String,
        date: { 
            type: Date, 
            default: Date.now 
        }
    }],
    isActive: {
        type: Boolean,
        default: true
    },
    tags: [{
        type: String,
        trim: true
    }],
    createdAt: { 
        type: Date, 
        default: Date.now 
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Indexes for better query performance
ServiceSchema.index({ category: 1 });
ServiceSchema.index({ location: 1 });
ServiceSchema.index({ price: 1 });
ServiceSchema.index({ rating: -1 });
ServiceSchema.index({ createdAt: -1 });

// Update the updatedAt field before saving
ServiceSchema.pre('save', function(next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('Service', ServiceSchema);
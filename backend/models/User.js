const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: [true, 'Password is required']
  },
  name: {
    type: String,
    trim: true
  },
  role: {
    type: String,
    enum: ['owner', 'provider'],
    default: 'owner'
  },
  phone: String,
  // Detailed address fields
  address: {
    street: String,
    houseNumber: String,
    box: String,
    postalCode: String,
    city: {
      type: String,
      required: [true, 'City is required']
    },
    country: {
      type: String,
      default: 'Belgium'
    }
  },
  // Keep location for backward compatibility and quick reference
  location: String,
  coordinates: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      default: [0, 0]
    }
  },
  profileImage: String,
  bio: String,
  experience: String,
  specializations: [String],
  services: [{
    type: { type: String, required: true },
    price: { type: Number, required: false },
    priceUnit: { type: String, required: false },
    description: String,
    isAvailable: { type: Boolean, default: true }
  }],
  responseTime: {
    type: String,
    enum: ['within_hour', 'within_day', 'within_week'],
    default: 'within_day'
  },
  rating: {
    type: Number,
    default: 0
  },
  totalReviews: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastActive: {
    type: Date,
    default: Date.now
  },
  social: {
    google: String,
    facebook: String,
    apple: String
  },
  // Store availability as a simple Mixed type to avoid validation
  availability: {
    type: mongoose.Schema.Types.Mixed,
    default: []
  },
  workingHours: {
    type: mongoose.Schema.Types.Mixed,
    default: {
      monday: { start: '09:00', end: '17:00', isAvailable: true },
      tuesday: { start: '09:00', end: '17:00', isAvailable: true },
      wednesday: { start: '09:00', end: '17:00', isAvailable: true },
      thursday: { start: '09:00', end: '17:00', isAvailable: true },
      friday: { start: '09:00', end: '17:00', isAvailable: true },
      saturday: { start: '09:00', end: '17:00', isAvailable: false },
      sunday: { start: '09:00', end: '17:00', isAvailable: false }
    }
  },
  slotDuration: {
    type: Number,
    default: 60
  },
  // Favorite providers (for owners)
  favoriteProviders: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  // Count of how many users have favorited this provider
  favoriteCount: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Index for location-based queries
userSchema.index({ coordinates: '2dsphere' });
userSchema.index({ 'services.type': 1 });
userSchema.index({ 'services.price': 1 });
userSchema.index({ lastActive: -1 });

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw error;
  }
};

// Helper method to check availability for a specific date range
userSchema.methods.checkAvailability = function(startDate, endDate) {
  if (!Array.isArray(this.availability)) return [];
  return this.availability.filter(avail => {
    const availDate = new Date(avail.date);
    return availDate >= startDate && availDate <= endDate && !avail.isFullyBooked;
  });
};

// Helper method to generate availability slots
userSchema.methods.generateAvailabilitySlots = function(date) {
  if (!this.workingHours) return [];
  
  const dayOfWeek = new Date(date).toLocaleLowerCase().slice(0, 3);
  const workingHour = this.workingHours[dayOfWeek];
  
  if (!workingHour || !workingHour.isAvailable) return [];
  
  const slots = [];
  const [startHour, startMinute] = (workingHour.start || '09:00').split(':').map(Number);
  const [endHour, endMinute] = (workingHour.end || '17:00').split(':').map(Number);
  
  let currentTime = new Date(date);
  currentTime.setHours(startHour, startMinute, 0);
  
  const endTime = new Date(date);
  endTime.setHours(endHour, endMinute, 0);
  
  while (currentTime < endTime) {
    const slotEndTime = new Date(currentTime);
    slotEndTime.setMinutes(slotEndTime.getMinutes() + (this.slotDuration || 60));
    
    if (slotEndTime <= endTime) {
      slots.push({
        startTime: currentTime.toTimeString().slice(0, 5),
        endTime: slotEndTime.toTimeString().slice(0, 5),
        isBooked: false
      });
    }
    
    currentTime = slotEndTime;
  }
  
  return slots;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
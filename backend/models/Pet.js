const mongoose = require('mongoose');

const petSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Pet name is required'],
    trim: true,
    maxlength: [50, 'Pet name cannot exceed 50 characters']
  },
  species: {
    type: String,
    required: [true, 'Pet species is required'],
    enum: ['dog', 'cat', 'bird', 'fish', 'rabbit', 'hamster', 'guinea_pig', 'reptile', 'other'],
    default: 'dog'
  },
  breed: {
    type: String,
    trim: true,
    maxlength: [100, 'Breed cannot exceed 100 characters']
  },
  age: {
    type: Number,
    min: [0, 'Age cannot be negative'],
    max: [50, 'Age cannot exceed 50 years']
  },
  ageUnit: {
    type: String,
    enum: ['months', 'years'],
    default: 'years'
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'unknown'],
    default: 'unknown'
  },
  size: {
    type: String,
    enum: ['small', 'medium', 'large', 'extra_large'],
    default: 'medium'
  },
  weight: {
    type: Number,
    min: [0, 'Weight cannot be negative'],
    max: [200, 'Weight cannot exceed 200 kg']
  },
  weightUnit: {
    type: String,
    enum: ['kg', 'lbs'],
    default: 'kg'
  },
  color: {
    type: String,
    trim: true,
    maxlength: [50, 'Color cannot exceed 50 characters']
  },
  medicalConditions: [{
    condition: {
      type: String,
      required: true,
      trim: true,
      maxlength: [100, 'Medical condition cannot exceed 100 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Medical condition description cannot exceed 500 characters']
    }
  }],
  medications: [{
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: [100, 'Medication name cannot exceed 100 characters']
    },
    dosage: {
      type: String,
      trim: true,
      maxlength: [100, 'Dosage cannot exceed 100 characters']
    },
    frequency: {
      type: String,
      trim: true,
      maxlength: [100, 'Frequency cannot exceed 100 characters']
    }
  }],
  allergies: [{
    type: String,
    trim: true,
    maxlength: [100, 'Allergy cannot exceed 100 characters']
  }],
  specialInstructions: {
    type: String,
    trim: true,
    maxlength: [1000, 'Special instructions cannot exceed 1000 characters']
  },
  emergencyContact: {
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Emergency contact name cannot exceed 100 characters']
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, 'Phone number cannot exceed 20 characters']
    }
  },
  vetInfo: {
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Vet name cannot exceed 100 characters']
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, 'Vet phone number cannot exceed 20 characters']
    },
    address: {
      type: String,
      trim: true,
      maxlength: [200, 'Vet address cannot exceed 200 characters']
    }
  },
  profileImage: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for efficient queries
petSchema.index({ owner: 1 });
petSchema.index({ species: 1 });
petSchema.index({ name: 1 });

// Virtual for age display
petSchema.virtual('ageDisplay').get(function() {
  if (!this.age) return 'Not specified';
  return `${this.age} ${this.ageUnit}`;
});

// Virtual for weight display
petSchema.virtual('weightDisplay').get(function() {
  if (!this.weight) return 'Not specified';
  return `${this.weight} ${this.weightUnit}`;
});

// Ensure virtual fields are serialized
petSchema.set('toJSON', { virtuals: true });

const Pet = mongoose.model('Pet', petSchema);

module.exports = Pet;

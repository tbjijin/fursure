const express = require('express');
const User = require('../models/User');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const auth = require('../middleware/auth');

const router = express.Router();

const API_BASE_URL = process.env.REACT_APP_API_URL ; 

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/profile-pictures';
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter for images only
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp)'));
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: fileFilter
});

// @route   GET /api/users/providers
// @desc    Get all pet care providers
// @access  Public
router.get('/providers', async (req, res) => {
  try {
    const { location, rating, sortBy = 'createdAt', order = 'desc' } = req.query;
    let filter = { 
      role: 'provider', 
      isActive: true 
    };
    
    // Location filter
    if (location) {
      filter.location = new RegExp(location, 'i');
    }
    
    // Rating filter
    if (rating) {
      filter.rating = { $gte: parseFloat(rating) };
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = order === 'asc' ? 1 : -1;

    const providers = await User.find(filter)
      .select('-password -emailVerificationToken -passwordResetToken -email -phone')
      .sort(sortOptions)
      .limit(50);

    res.json({
      success: true,
      count: providers.length,
      data: providers
    });
  } catch (error) {
    console.error('Get providers error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching providers',
      error: error.message
    });
  }
});

// @route   GET /api/users/provider/:id
// @desc    Get single provider details
// @access  Public
router.get('/provider/:id', async (req, res) => {
  try {
    // Validate the ID parameter
    if (!req.params.id || req.params.id === 'undefined' || req.params.id === 'null') {
      return res.status(400).json({
        success: false,
        message: 'Invalid provider ID'
      });
    }

    const provider = await User.findById(req.params.id)
      .select('-password -emailVerificationToken -passwordResetToken -email -phone');
    
    if (!provider) {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }

    if (provider.role !== 'provider' || !provider.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }

    // Convert to plain object
    const providerData = provider.toObject();

    // Calculate distance if ownerId is provided
    if (req.query.ownerId) {
      try {
        const owner = await User.findById(req.query.ownerId).select('coordinates location address favoriteProviders');
        if (owner) {
          const { calculateUserDistance, formatDistance } = require('../utils/distanceService');
          const distance = calculateUserDistance(owner, provider);
          const isFavorite = owner.favoriteProviders && owner.favoriteProviders.includes(provider._id.toString());
          
          providerData.distance = distance;
          providerData.distanceFormatted = distance ? formatDistance(distance, distance > 100) : 'Distance unknown';
          providerData.isFavorite = isFavorite || false;
        }
      } catch (error) {
        console.error('Error calculating distance for provider:', error);
      }
    }

    res.json({
      success: true,
      data: providerData
    });
  } catch (error) {
    console.error('Get provider error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching provider',
      error: error.message
    });
  }
});

// @route   POST /api/users/upload-profile-picture
// @desc    Upload profile picture
// @access  Private
router.post('/upload-profile-picture', auth, async (req, res) => {
  try {

    // Handle file upload
    upload.single('profilePicture')(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'File too large. Maximum size is 5MB.'
          });
        }
        return res.status(400).json({
          success: false,
          message: 'File upload error: ' + err.message
        });
      } else if (err) {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded'
        });
      }

      try {
        // Get user and update profile picture
        const user = await User.findById(req.user.id);
        if (!user) {
          // Delete uploaded file if user not found
          fs.unlinkSync(req.file.path);
          return res.status(404).json({
            success: false,
            message: 'User not found'
          });
        }

        // Delete old profile picture if exists
        if (user.profileImage) {
          const oldImagePath = user.profileImage.replace(`${API_BASE_URL}/`, '');
          if (fs.existsSync(oldImagePath)) {
            fs.unlinkSync(oldImagePath);
          }
        }

        // Update user with new profile picture URL
        const profileImageUrl = `${API_BASE_URL}/uploads/profile-pictures/${req.file.filename}`;
        user.profileImage = profileImageUrl;
        await user.save();

        // Update stored user data in response
        const updatedUser = await User.findById(req.user.id).select('-password');

        res.json({
          success: true,
          message: 'Profile picture uploaded successfully',
          user: updatedUser
        });
      } catch (error) {
        // Delete uploaded file on error
        if (req.file) {
          fs.unlinkSync(req.file.path);
        }
        
        console.error('Profile picture upload error:', error);
        res.status(500).json({
          success: false,
          message: 'Server error while uploading profile picture'
        });
      }
    });
  } catch (error) {
    console.error('Upload profile picture error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   DELETE /api/users/remove-profile-picture
// @desc    Remove profile picture
// @access  Private
router.delete('/remove-profile-picture', async (req, res) => {
  try {
    // Check authentication
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token provided, authorization denied'
      });
    }

    const jwt = require('jsonwebtoken');
    const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';
    
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Delete profile picture file if exists
    if (user.profileImage) {
      const imagePath = user.profileImage.replace(`${API_BASE_URL}/`, '');
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    // Update user
    user.profileImage = '';
    await user.save();

    const updatedUser = await User.findById(decoded.userId).select('-password');

    res.json({
      success: true,
      message: 'Profile picture removed successfully',
      data: {
        user: updatedUser
      }
    });
  } catch (error) {
    console.error('Remove profile picture error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing profile picture'
    });
  }
});

// @route   POST /api/users/favorites/:providerId
// @desc    Add provider to favorites
// @access  Private
router.post('/favorites/:providerId', auth, async (req, res) => {
  try {
    const { providerId } = req.params;
    const userId = req.user.id;

    // Check if provider exists
    const provider = await User.findById(providerId);
    if (!provider || provider.role !== 'provider') {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }

    // Check if already favorited
    const user = await User.findById(userId);
    if (user.favoriteProviders && user.favoriteProviders.includes(providerId)) {
      return res.status(400).json({
        success: false,
        message: 'Provider already in favorites'
      });
    }

    // Add to favorites
    await User.findByIdAndUpdate(userId, {
      $push: { favoriteProviders: providerId }
    });

    // Increment favorite count for provider
    await User.findByIdAndUpdate(providerId, {
      $inc: { favoriteCount: 1 }
    });

    res.json({
      success: true,
      message: 'Provider added to favorites'
    });
  } catch (error) {
    console.error('Add favorite error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while adding favorite'
    });
  }
});

// @route   DELETE /api/users/favorites/:providerId
// @desc    Remove provider from favorites
// @access  Private
router.delete('/favorites/:providerId', auth, async (req, res) => {
  try {
    const { providerId } = req.params;
    const userId = req.user.id;

    // Remove from favorites
    await User.findByIdAndUpdate(userId, {
      $pull: { favoriteProviders: providerId }
    });

    // Decrement favorite count for provider
    await User.findByIdAndUpdate(providerId, {
      $inc: { favoriteCount: -1 }
    });

    res.json({
      success: true,
      message: 'Provider removed from favorites'
    });
  } catch (error) {
    console.error('Remove favorite error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing favorite'
    });
  }
});

// @route   GET /api/users/favorites
// @desc    Get user's favorite providers
// @access  Private
router.get('/favorites', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId)
      .populate('favoriteProviders', 'name profileImage rating totalReviews location services')
      .select('favoriteProviders');

    res.json({
      success: true,
      data: user.favoriteProviders || []
    });
  } catch (error) {
    console.error('Get favorites error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching favorites'
    });
  }
});

module.exports = router;
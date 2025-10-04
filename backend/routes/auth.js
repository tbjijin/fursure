const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { updateUserCoordinates } = require('../services/geocodingService');

// Register user
router.post('/register', async (req, res) => {
  try {
    const { email, password, role, name, phone, location, address, bio, services, specializations } = req.body;

    // Validate input
    const errors = {};
    if (!email) {
      errors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      errors.email = 'Email is invalid';
    }

    if (!password) {
      errors.password = 'Password is required';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        errors
      });
    }

    // Check if user exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({
        success: false,
        message: 'User already exists'
      });
    }

    // Handle services array - only for providers, and only if provided
    let processedServices = [];
    if (role === 'provider' && services && Array.isArray(services)) {
      processedServices = services.map(service => {
        // For registration, only store service type, no price required
        return {
          type: service.type,
          isAvailable: true
        };
      });
    }

    // Create user with provided data and default values
    user = new User({
      email,
      password,
      name: name || '',
      phone: phone || '',
      location: address?.city || '', // Set location from city
      address: address || {
        street: '',
        houseNumber: '',
        box: '',
        postalCode: '',
        city: '',
        country: 'Belgium'
      },
      bio: bio || '',
      role: role || 'owner',
      services: processedServices,
      specializations: specializations || [],
      availability: [], // Initialize as empty array
      workingHours: {
        monday: { start: '09:00', end: '17:00', isAvailable: true },
        tuesday: { start: '09:00', end: '17:00', isAvailable: true },
        wednesday: { start: '09:00', end: '17:00', isAvailable: true },
        thursday: { start: '09:00', end: '17:00', isAvailable: true },
        friday: { start: '09:00', end: '17:00', isAvailable: true },
        saturday: { start: '09:00', end: '17:00', isAvailable: false },
        sunday: { start: '09:00', end: '17:00', isAvailable: false }
      }
    });

    await user.save();

    // Update coordinates based on address
    try {
      await updateUserCoordinates(user);
      await user.save();
    } catch (geocodingError) {
      console.error('Geocoding error during registration:', geocodingError);
      // Continue without coordinates - not critical for registration
    }

    // Create token
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: '7d'
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        location: user.location,
        bio: user.bio,
        role: user.role,
        services: user.services,
        specializations: user.specializations,
        profileImage: user.profileImage,
        createdAt: user.createdAt,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during registration'
    });
  }
});

// Login user
router.post('/login', async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;

    // Validate input
    const errors = {};
    if (!email) errors.email = 'Email is required';
    if (!password) errors.password = 'Password is required';

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        errors
      });
    }

    // Check if user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last active
    user.lastActive = new Date();
    await user.save();

    // Create token
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: rememberMe ? '30d' : '7d'
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        location: user.location,
        bio: user.bio,
        role: user.role,
        services: user.services,
        specializations: user.specializations,
        profileImage: user.profileImage,
        createdAt: user.createdAt,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during login'
    });
  }
});

// Get current user profile
router.get('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching profile'
    });
  }
});

// Update user profile
router.put('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const updateData = { ...req.body };
    delete updateData.password; // Prevent password updates through this route
    delete updateData.role; // Prevent role updates
    
    // If email is being updated, check if it's already taken
    if (updateData.email && updateData.email !== user.email) {
      const existingUser = await User.findOne({ email: updateData.email });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
    }

    // Handle services array - only for providers
    if (user.role === 'provider' && updateData.services && Array.isArray(updateData.services)) {
      updateData.services = updateData.services.map(service => {
        // For profile updates, allow prices but make them optional
        const processedService = {
          type: service.type,
          isAvailable: service.isAvailable !== undefined ? service.isAvailable : true
        };
        
        // Only add price and priceUnit if they have values
        if (service.price && service.price !== '' && service.price !== null) {
          processedService.price = parseFloat(service.price);
        }
        if (service.priceUnit && service.priceUnit !== '' && service.priceUnit !== null) {
          processedService.priceUnit = service.priceUnit;
        }
        if (service.description) {
          processedService.description = service.description;
        }
        
        return processedService;
      });
    } else if (user.role === 'owner') {
      // Owners don't have services, remove if accidentally sent
      delete updateData.services;
    }

    // Update user fields
    Object.keys(updateData).forEach(key => {
      if (updateData[key] !== undefined) {
        user[key] = updateData[key];
      }
    });

    await user.save();

    // Update coordinates if address was changed
    if (updateData.address) {
      try {
        await updateUserCoordinates(user);
        await user.save();
      } catch (geocodingError) {
        console.error('Geocoding error during profile update:', geocodingError);
        // Continue without coordinates - not critical for profile update
      }
    }

    res.json({
      success: true,
      message: `Profile updated successfully for user: ${user.name}`,
      user
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating profile'
    });
  }
});

module.exports = router;
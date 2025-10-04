const express = require('express');
const router = express.Router();
const Pet = require('../models/Pet');
const User = require('../models/User');
const auth = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const API_BASE_URL = process.env.REACT_APP_API_URL ; 

// Configure multer for pet profile pictures
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/pet-pictures';
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'pet-' + uniqueSuffix + path.extname(file.originalname));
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

// @route   GET /api/pets
// @desc    Get all pets for the authenticated user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const pets = await Pet.find({ owner: req.user.id, isActive: true })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: pets.length,
      pets
    });
  } catch (error) {
    console.error('Get pets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching pets',
      error: error.message
    });
  }
});

// @route   GET /api/pets/:id
// @desc    Get single pet by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const pet = await Pet.findOne({ 
      _id: req.params.id, 
      owner: req.user.id,
      isActive: true 
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: 'Pet not found'
      });
    }

    res.json({
      success: true,
      pet
    });
  } catch (error) {
    console.error('Get pet error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching pet',
      error: error.message
    });
  }
});

// @route   POST /api/pets
// @desc    Create a new pet
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    // Handle medications format conversion
    let petData = { ...req.body, owner: req.user.id };
    
    if (petData.medications && Array.isArray(petData.medications)) {
      petData.medications = petData.medications.map(med => {
        if (typeof med === 'string') {
          return { name: med, dosage: '', frequency: '' };
        }
        return med;
      });
    }

    const pet = new Pet(petData);
    await pet.save();

    // Add pet reference to user's pets array
    await User.findByIdAndUpdate(
      req.user.id,
      { $push: { pets: pet._id } },
      { new: true }
    );

    res.status(201).json({
      success: true,
      message: 'Pet created successfully',
      pet
    });
  } catch (error) {
    console.error('Create pet error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating pet',
      error: error.message
    });
  }
});

// @route   PUT /api/pets/:id
// @desc    Update a pet
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const pet = await Pet.findOne({ 
      _id: req.params.id, 
      owner: req.user.id,
      isActive: true 
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: 'Pet not found'
      });
    }

    // Update pet data with proper format handling
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        // Handle medications format conversion
        if (key === 'medications' && Array.isArray(req.body[key])) {
          // Convert string array to object array if needed
          pet[key] = req.body[key].map(med => {
            if (typeof med === 'string') {
              return { name: med, dosage: '', frequency: '' };
            }
            return med;
          });
        } else {
          pet[key] = req.body[key];
        }
      }
    });

    await pet.save();

    res.json({
      success: true,
      message: 'Pet updated successfully',
      pet
    });
  } catch (error) {
    console.error('Update pet error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating pet',
      error: error.message
    });
  }
});

// @route   DELETE /api/pets/:id
// @desc    Delete a pet (soft delete)
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const pet = await Pet.findOne({ 
      _id: req.params.id, 
      owner: req.user.id,
      isActive: true 
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: 'Pet not found'
      });
    }

    // Soft delete - set isActive to false
    pet.isActive = false;
    await pet.save();

    // Remove pet reference from user's pets array
    await User.findByIdAndUpdate(
      req.user.id,
      { $pull: { pets: pet._id } },
      { new: true }
    );

    res.json({
      success: true,
      message: 'Pet deleted successfully'
    });
  } catch (error) {
    console.error('Delete pet error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting pet',
      error: error.message
    });
  }
});

// @route   POST /api/pets/:id/upload-picture
// @desc    Upload pet profile picture
// @access  Private
router.post('/:id/upload-picture', auth, async (req, res) => {
  try {
    const pet = await Pet.findOne({ 
      _id: req.params.id, 
      owner: req.user.id,
      isActive: true 
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: 'Pet not found'
      });
    }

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
        // Delete old profile picture if exists
        if (pet.profileImage) {
          const oldImagePath = pet.profileImage.replace(`${API_BASE_URL}/`, '');
          if (fs.existsSync(oldImagePath)) {
            fs.unlinkSync(oldImagePath);
          }
        }

        // Update pet with new profile picture URL
        const profileImageUrl = `${API_BASE_URL}/uploads/pet-pictures/${req.file.filename}`;
        pet.profileImage = profileImageUrl;
        await pet.save();

        res.json({
          success: true,
          message: 'Pet profile picture uploaded successfully',
          pet
        });
      } catch (error) {
        // Delete uploaded file on error
        if (req.file) {
          fs.unlinkSync(req.file.path);
        }
        
        console.error('Pet profile picture upload error:', error);
        res.status(500).json({
          success: false,
          message: 'Server error while uploading pet profile picture'
        });
      }
    });
  } catch (error) {
    console.error('Upload pet profile picture error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

// @route   DELETE /api/pets/:id/remove-picture
// @desc    Remove pet profile picture
// @access  Private
router.delete('/:id/remove-picture', auth, async (req, res) => {
  try {
    const pet = await Pet.findOne({ 
      _id: req.params.id, 
      owner: req.user.id,
      isActive: true 
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: 'Pet not found'
      });
    }

    // Delete profile picture file if exists
    if (pet.profileImage) {
      const imagePath = pet.profileImage.replace(`${API_BASE_URL}/`, '');
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    // Update pet
    pet.profileImage = '';
    await pet.save();

    res.json({
      success: true,
      message: 'Pet profile picture removed successfully',
      pet
    });
  } catch (error) {
    console.error('Remove pet profile picture error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing pet profile picture'
    });
  }
});

module.exports = router;

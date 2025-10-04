const express = require('express');
const router = express.Router();
const passport = require('passport');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';

// Helper function to generate JWT token
const generateToken = (user) => {
    return jwt.sign(
        { userId: user._id, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );
};

// Store role before social auth
router.get('/set-role/:role', (req, res) => {
    req.session.signupRole = req.params.role;
    res.json({ success: true, message: 'Role set for social signup' });
});

// Google Auth Routes
router.get('/google',
    passport.authenticate('google', { 
        scope: ['profile', 'email'],
        prompt: 'select_account'
    })
);

router.get('/google/callback',
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req, res) => {
        const token = generateToken(req.user);
        res.redirect(`/auth-callback?token=${token}`);
    }
);

// Facebook Auth Routes
router.get('/facebook',
    passport.authenticate('facebook', { 
        scope: ['email', 'public_profile']
    })
);

router.get('/facebook/callback',
    passport.authenticate('facebook', { failureRedirect: '/login' }),
    (req, res) => {
        const token = generateToken(req.user);
        res.redirect(`/auth-callback?token=${token}`);
    }
);

// Instagram Auth Routes
router.get('/instagram',
    passport.authenticate('instagram')
);

router.get('/instagram/callback',
    passport.authenticate('instagram', { failureRedirect: '/login' }),
    (req, res) => {
        const token = generateToken(req.user);
        res.redirect(`/auth-callback?token=${token}`);
    }
);

module.exports = router;

const express = require('express');
const router = express.Router();
const passport = require('passport');
const jwt = require('jsonwebtoken');
const FRONTEND_URL = process.env.REACT_APP_FRONTEND_URL ; 

// Debug middleware
router.use((req, res, next) => {
    console.log('OAuth Route:', {
        path: req.path,
        method: req.method,
        session: req.session,
        headers: req.headers
    });
    next();
});

// Store role before OAuth
router.get('/set-role/:role', (req, res) => {
    req.session.role = req.params.role;
    console.log('Role set:', req.params.role);
    res.json({ success: true });
});

// Google OAuth Routes
router.get('/google',
    (req, res, next) => {
        console.log('Starting Google OAuth...');
        next();
    },
    passport.authenticate('google', { 
        scope: ['profile', 'email'],
        prompt: 'select_account'
    })
);

router.get('/google/callback',
    (req, res, next) => {
        console.log('Google OAuth Callback received');
        next();
    },
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req, res) => {
        try {
            console.log('Google OAuth Success, User:', req.user);

            const token = jwt.sign(
                { userId: req.user._id, role: req.user.role },
                process.env.JWT_SECRET || 'your-jwt-secret',
                { expiresIn: '7d' }
            );

            // Redirect to frontend with token
            res.redirect(`${FRONTEND_URL}/auth-callback?token=${token}`);
        } catch (error) {
            console.error('Token generation error:', error);
            res.redirect('/login?error=auth_failed');
        }
    }
);

module.exports = router;
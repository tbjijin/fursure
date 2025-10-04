const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../models/User');

const API_BASE_URL = process.env.REACT_APP_API_URL ; 

// Validate required environment variables
const requiredEnvVars = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'];
const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingEnvVars.length > 0) {
    console.error('Missing required environment variables:', missingEnvVars);
    console.error('Current environment:', {
        NODE_ENV: process.env.NODE_ENV,
        googleClientIdExists: !!process.env.GOOGLE_CLIENT_ID,
        googleClientSecretExists: !!process.env.GOOGLE_CLIENT_SECRET
    });
    process.exit(1);
}

// Google OAuth Strategy
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${API_BASE_URL}/api/auth/google/callback`,
    passReqToCallback: true
}, async (req, accessToken, refreshToken, profile, done) => {
    try {
        console.log('Google OAuth Profile:', {
            id: profile.id,
            displayName: profile.displayName,
            email: profile.emails?.[0]?.value,
            hasPhoto: !!profile.photos?.[0]?.value
        });

        // Check if user exists
        let user = await User.findOne({ 'social.google.id': profile.id });
        
        if (!user) {
            // Try finding by email as fallback
            user = await User.findOne({ email: profile.emails[0].value });
        }
        
        if (user) {
            // Update user's Google ID if not set
            if (!user.social?.google?.id) {
                user.social = {
                    ...user.social,
                    google: {
                        id: profile.id,
                        email: profile.emails[0].value
                    }
                };
            }
            // Update profile picture if they don't have one
            if (!user.profileImage && profile.photos?.[0]?.value) {
                user.profileImage = profile.photos[0].value;
            }
            await user.save();
            return done(null, user);
        }

        // Create new user
        user = new User({
            name: profile.displayName,
            email: profile.emails[0].value,
            profileImage: profile.photos?.[0]?.value || '',
            password: 'OAUTH_' + Math.random().toString(36).substring(7),
            role: req.session?.role || 'owner',
            isVerified: true,
            social: {
                google: {
                    id: profile.id,
                    email: profile.emails[0].value
                }
            }
        });

        await user.save();
        console.log('New user created from Google OAuth:', user.email);
        done(null, user);
    } catch (error) {
        console.error('Google OAuth Error:', error);
        done(error, null);
    }
}));

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const user = await User.findById(id);
        done(null, user);
    } catch (error) {
        done(error, null);
    }
});

module.exports = passport;
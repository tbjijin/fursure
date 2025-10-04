const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const InstagramStrategy = require('passport-instagram').Strategy;
const User = require('../models/User');

const API_BASE_URL = process.env.REACT_APP_API_URL ; 

// Google OAuth Strategy
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${API_BASE_URL}/api/auth/google/callback`,
    passReqToCallback: true
}, async (req, accessToken, refreshToken, profile, done) => {
    try {
        // Check if user already exists
        let user = await User.findOne({ email: profile.emails[0].value });
        
        if (user) {
            // Update user's profile picture if they don't have one
            if (!user.profileImage && profile.photos && profile.photos[0]) {
                user.profileImage = profile.photos[0].value;
                await user.save();
            }
            return done(null, user);
        }

        // Create new user
        user = new User({
            name: profile.displayName,
            email: profile.emails[0].value,
            profileImage: profile.photos ? profile.photos[0].value : '',
            password: 'SOCIAL_AUTH_' + Math.random().toString(36).substring(7),
            role: req.session.signupRole || 'owner', // Default to owner if role not specified
            isVerified: true // Auto verify social login users
        });

        await user.save();
        done(null, user);
    } catch (error) {
        done(error, null);
    }
}));

// Facebook OAuth Strategy
passport.use(new FacebookStrategy({
    clientID: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    callbackURL: `${API_BASE_URL}/api/auth/facebook/callback`,
    profileFields: ['id', 'displayName', 'photos', 'email'],
    passReqToCallback: true
}, async (req, accessToken, refreshToken, profile, done) => {
    try {
        let user = await User.findOne({ email: profile.emails[0].value });
        
        if (user) {
            if (!user.profileImage && profile.photos && profile.photos[0]) {
                user.profileImage = profile.photos[0].value;
                await user.save();
            }
            return done(null, user);
        }

        user = new User({
            name: profile.displayName,
            email: profile.emails[0].value,
            profileImage: profile.photos ? profile.photos[0].value : '',
            password: 'SOCIAL_AUTH_' + Math.random().toString(36).substring(7),
            role: req.session.signupRole || 'owner',
            isVerified: true
        });

        await user.save();
        done(null, user);
    } catch (error) {
        done(error, null);
    }
}));

// Instagram OAuth Strategy
passport.use(new InstagramStrategy({
    clientID: process.env.INSTAGRAM_CLIENT_ID,
    clientSecret: process.env.INSTAGRAM_CLIENT_SECRET,
    callbackURL: `${API_BASE_URL}/api/auth/instagram/callback`,
    passReqToCallback: true
}, async (req, accessToken, refreshToken, profile, done) => {
    try {
        // Instagram Basic Display API doesn't provide email, so we'll use username as unique identifier
        let user = await User.findOne({ 'social.instagram.id': profile.id });
        
        if (user) {
            if (!user.profileImage && profile.photos && profile.photos[0]) {
                user.profileImage = profile.photos[0].value;
                await user.save();
            }
            return done(null, user);
        }

        user = new User({
            name: profile.displayName || profile.username,
            email: `${profile.username}@instagram.user`,
            profileImage: profile.photos ? profile.photos[0].value : '',
            password: 'SOCIAL_AUTH_' + Math.random().toString(36).substring(7),
            role: req.session.signupRole || 'owner',
            isVerified: true,
            social: {
                instagram: {
                    id: profile.id,
                    username: profile.username
                }
            }
        });

        await user.save();
        done(null, user);
    } catch (error) {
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

const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const StripeExpressService = require('../services/stripeExpressService');
const User = require('../models/User');

// POST /api/stripe/create-express-account
// Create a Stripe Express account for a provider
router.post('/create-express-account', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Check if user is a provider
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can create Stripe accounts'
      });
    }

    // Check if user already has a Stripe account
    if (req.user.stripeAccountId) {
      return res.status(400).json({
        success: false,
        message: 'User already has a Stripe account',
        accountId: req.user.stripeAccountId
      });
    }

    const result = await StripeExpressService.createExpressAccount(userId);
    
    res.json(result);
  } catch (error) {
    console.error('Error creating Express account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create Stripe account',
      error: error.message
    });
  }
});

// POST /api/stripe/create-account-session
// Create an account session for embedded onboarding
router.post('/create-account-session', auth, async (req, res) => {
  try {
    console.log('🔍 create-account-session request received');
    console.log('Request headers:', req.headers);
    console.log('Request user:', req.user);
    console.log('Request body:', req.body);
    
    const { accountId } = req.body;
    const userId = req.user.id;
    
    // Check if user is a provider
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can create account sessions'
      });
    }

    // Validate accountId format
    if (!accountId || !accountId.startsWith('acct_')) {
      return res.status(400).json({
        success: false,
        message: 'Invalid account ID format'
      });
    }

    // Get fresh user data to check account ownership
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify the account belongs to the user
    if (user.stripeAccountId !== accountId) {
      console.log('Account ownership mismatch:', {
        userStripeAccountId: user.stripeAccountId,
        requestedAccountId: accountId
      });
      return res.status(403).json({
        success: false,
        message: 'Account does not belong to this user. Please refresh the page and try again.',
        code: 'ACCOUNT_OWNERSHIP_MISMATCH'
      });
    }

    const result = await StripeExpressService.createAccountSession(accountId);
    
    res.json(result);
  } catch (error) {
    console.error('Error creating account session:', error);
    
    let errorMessage = 'Failed to create account session';
    let statusCode = 500;
    
    if (error.type === 'StripeInvalidRequestError') {
      if (error.code === 'resource_missing') {
        errorMessage = 'Stripe account not found. Please refresh the page and try again.';
        statusCode = 404;
      } else if (error.code === 'invalid_request_error') {
        errorMessage = 'Invalid account session request. Please try again.';
        statusCode = 400;
      }
    } else if (error.message?.includes('connect')) {
      errorMessage = 'Stripe Connect service unavailable. Please try again later.';
      statusCode = 503;
    }
    
    res.status(statusCode).json({
      success: false,
      message: errorMessage,
      error: error.message,
      code: error.code || 'ACCOUNT_SESSION_ERROR'
    });
  }
});

// GET /api/stripe/account-status/:userId
// Get Stripe account status for a user
router.get('/account-status/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Check if user is requesting their own status or is admin
    if (req.user.id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const result = await StripeExpressService.getAccountStatus(userId);
    res.json(result);
  } catch (error) {
    console.error('Error getting account status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get account status',
      error: error.message
    });
  }
});

// GET /api/stripe/account-status
// Get current user's Stripe account status
router.get('/account-status', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await StripeExpressService.getAccountStatus(userId);
    res.json(result);
  } catch (error) {
    console.error('Error getting account status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get account status',
      error: error.message
    });
  }
});

// GET /api/stripe/dashboard-link
// Get Stripe dashboard link for provider
router.get('/dashboard-link', auth, async (req, res) => {
  try {
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can access dashboard'
      });
    }

    if (!req.user.stripeAccountId) {
      return res.status(400).json({
        success: false,
        message: 'No Stripe account found'
      });
    }

    const dashboardUrl = await StripeExpressService.getDashboardLink(req.user.stripeAccountId);
    
    res.json({
      success: true,
      dashboardUrl
    });
  } catch (error) {
    console.error('Error getting dashboard link:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get dashboard link',
      error: error.message
    });
  }
});

// POST /api/stripe/authorize-payment
// Authorize payment (authorization-then-capture flow)
router.post('/authorize-payment', auth, async (req, res) => {
  try {
    const { bookingId, amount, currency = 'eur' } = req.body;
    
    if (!bookingId || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID and amount are required'
      });
    }

    const result = await StripeExpressService.authorizePayment(bookingId, amount, currency);
    res.json(result);
  } catch (error) {
    console.error('Error authorizing payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to authorize payment',
      error: error.message
    });
  }
});

// POST /api/stripe/capture-payment
// Capture authorized payment
router.post('/capture-payment', auth, async (req, res) => {
  try {
    const { paymentIntentId } = req.body;
    
    if (!paymentIntentId) {
      return res.status(400).json({
        success: false,
        message: 'Payment intent ID is required'
      });
    }

    const result = await StripeExpressService.capturePayment(paymentIntentId);
    res.json(result);
  } catch (error) {
    console.error('Error capturing payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to capture payment',
      error: error.message
    });
  }
});

// PUT /api/stripe/update-payout-schedule
// Update payout schedule for provider
router.put('/update-payout-schedule', auth, async (req, res) => {
  try {
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can update payout schedule'
      });
    }

    const { schedule } = req.body;
    
    if (!schedule) {
      return res.status(400).json({
        success: false,
        message: 'Payout schedule is required'
      });
    }

    const result = await StripeExpressService.updatePayoutSchedule(req.user.id, schedule);
    res.json(result);
  } catch (error) {
    console.error('Error updating payout schedule:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update payout schedule',
      error: error.message
    });
  }
});

// POST /api/stripe/instant-payout
// Create instant payout for provider
router.post('/instant-payout', auth, async (req, res) => {
  try {
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can create instant payouts'
      });
    }

    const { amount } = req.body;
    
    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid amount is required'
      });
    }

    const result = await StripeExpressService.createInstantPayout(req.user.id, amount);
    res.json(result);
  } catch (error) {
    console.error('Error creating instant payout:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create instant payout',
      error: error.message
    });
  }
});

// Add existing Stripe account
router.post('/add-existing-account', auth, async (req, res) => {
  try {
    const { accountId } = req.body;
    const userId = req.user.id;
    
    if (req.user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Only providers can add Stripe accounts'
      });
    }
    
    if (!accountId || !accountId.startsWith('acct_')) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Stripe account ID format'
      });
    }
    
    // Verify the account exists in Stripe
    try {
      const account = await stripe.accounts.retrieve(accountId);
      
      if (account.type !== 'express') {
        return res.status(400).json({
          success: false,
          message: 'Only Stripe Express accounts are supported'
        });
      }
      
      // Update user with the existing account
      const user = await User.findByIdAndUpdate(
        userId,
        {
          stripeAccountId: accountId,
          paymentStatus: account.charges_enabled ? 'active' : 'pending_onboarding',
          chargesEnabled: account.charges_enabled,
          payoutsEnabled: account.payouts_enabled,
          lastStripeUpdate: new Date()
        },
        { new: true }
      );
      
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      
      res.json({
        success: true,
        message: 'Existing Stripe account added successfully',
        accountId: accountId,
        accountStatus: account.charges_enabled ? 'active' : 'pending_onboarding'
      });
      
    } catch (stripeError) {
      console.error('Stripe account verification error:', stripeError);
      return res.status(400).json({
        success: false,
        message: 'Invalid or inaccessible Stripe account'
      });
    }
    
  } catch (error) {
    console.error('Error adding existing account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add existing account',
      error: error.message
    });
  }
});

module.exports = router;

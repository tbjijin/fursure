const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const PaymentService = require('../services/paymentService');
const Booking = require('../models/Booking');
const User = require('../models/User');
const { stripe } = require('../config/stripe');

// Check payment methods and create payment intent for booking
router.post('/create-payment-intent', auth, async (req, res) => {
  try {
    const { bookingId } = req.body;
    
    // For testing purposes, create a mock booking if bookingId is 'test'
    let booking;
    if (bookingId === 'test') {
      booking = {
        _id: 'test-booking-id',
        owner: { _id: req.user.id, name: req.user.name, email: req.user.email },
        provider: { _id: 'test-provider-id', name: 'Test Provider', email: 'provider@test.com' },
        totalPrice: 24,
        slotCount: 1,
        serviceDetails: { type: 'Dog Walking' }
      };
    } else {
      // Validate ObjectId format
      if (!bookingId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid booking ID format'
        });
      }

      // Get booking details
      booking = await Booking.findById(bookingId)
        .populate('provider', 'name email')
        .populate('owner', 'name email');
      
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      // Check if user is the owner of the booking
      if (booking.owner._id.toString() !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to pay for this booking'
        });
      }
    }

    // Check if booking is already paid
    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Booking is already paid'
      });
    }

    // Get or create Stripe customer
    const customerId = await PaymentService.createOrGetCustomer(req.user);
    
    // Update user with Stripe customer ID if not already set
    if (!req.user.stripeCustomerId) {
      await User.findByIdAndUpdate(req.user.id, { stripeCustomerId: customerId });
    }

    // Check if user has existing payment methods
    let existingPaymentMethods = [];
    try {
      const paymentMethods = await stripe.paymentMethods.list({
        customer: customerId,
        type: 'card',
      });
      existingPaymentMethods = paymentMethods.data.map(pm => ({
        id: pm.id,
        brand: pm.card.brand,
        last4: pm.card.last4,
        expMonth: pm.card.exp_month,
        expYear: pm.card.exp_year,
        isDefault: false
      }));
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      // Continue without existing payment methods
    }

    // Get provider's Stripe Connect account ID (if available)
    let providerConnectAccountId = null;
    if (bookingId !== 'test' && booking.provider?.stripeConnectAccountId) {
      providerConnectAccountId = booking.provider.stripeConnectAccountId;
    }

    // Create payment intent
    const { paymentIntent, amounts } = await PaymentService.createPaymentIntent(booking, customerId, providerConnectAccountId);
    
    // Update booking with payment information (only for real bookings, not test bookings)
    if (bookingId !== 'test') {
      await Booking.findByIdAndUpdate(bookingId, {
        serviceCharge: amounts.serviceCharge,
        finalAmount: amounts.totalAmount,
        stripeCustomerId: customerId,
        stripePaymentIntentId: paymentIntent.id
      });
    }

    res.json({
      success: true,
      data: {
        paymentIntent: {
          id: paymentIntent.id,
          client_secret: paymentIntent.client_secret
        },
        amounts: {
          baseAmount: amounts.baseAmount,
          serviceCharge: amounts.serviceCharge,
          totalAmount: amounts.totalAmount
        },
        existingPaymentMethods: existingPaymentMethods,
        hasExistingPaymentMethods: existingPaymentMethods.length > 0
      }
    });
  } catch (error) {
    console.error('Create payment intent error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create payment intent'
    });
  }
});

// Save payment method during booking
router.post('/save-payment-method', auth, async (req, res) => {
  try {
    const { paymentMethodId, saveForFuture } = req.body;
    
    if (!paymentMethodId) {
      return res.status(400).json({
        success: false,
        message: 'Payment method ID is required'
      });
    }

    // Get or create Stripe customer
    const customerId = await PaymentService.createOrGetCustomer(req.user);
    
    // Update user with Stripe customer ID if not already set
    if (!req.user.stripeCustomerId) {
      await User.findByIdAndUpdate(req.user.id, { stripeCustomerId: customerId });
    }

    if (saveForFuture) {
      // Attach payment method to customer for future use
      await stripe.paymentMethods.attach(paymentMethodId, {
        customer: customerId,
      });
    }

    res.json({
      success: true,
      message: saveForFuture ? 'Payment method saved for future use' : 'Payment method used for this booking only'
    });
  } catch (error) {
    console.error('Save payment method error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save payment method'
    });
  }
});

// Confirm payment
router.post('/confirm-payment', auth, async (req, res) => {
  try {
    const { paymentIntentId } = req.body;
    
    // Retrieve payment intent from Stripe
    const paymentIntent = await PaymentService.retrievePaymentIntent(paymentIntentId);
    
    if (paymentIntent.status === 'succeeded') {
      // Find and update booking
      const booking = await Booking.findOne({ stripePaymentIntentId: paymentIntentId })
        .populate('provider');
      
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      // Update booking status
      await Booking.findOneAndUpdate(
        { stripePaymentIntentId: paymentIntentId },
        {
          paymentStatus: 'paid',
          paidAmount: paymentIntent.amount / 100,
          paidAt: new Date()
        }
      );

      // Now mark the slots as booked in provider's availability
      const provider = booking.provider;
      const bookingDate = new Date(booking.date);
      
      // Ensure availability is an array
      if (!Array.isArray(provider.availability)) {
        provider.availability = [];
      }
      
      // Add slots to provider's availability
      const slotsToAdd = booking.timeSlots.map(timeSlot => ({
        time: timeSlot,
        isBooked: true,
        bookingId: booking._id
      }));

      // Check if there's already an entry for this date
      const existingAvailability = provider.availability.find(
        a => a.date.toDateString() === bookingDate.toDateString()
      );

      if (existingAvailability) {
        // Add slots to existing entry
        existingAvailability.slots.push(...slotsToAdd);
      } else {
        // Create new entry
        provider.availability.push({
          date: bookingDate,
          slots: slotsToAdd
        });
      }

      await provider.save();

      res.json({
        success: true,
        message: 'Payment confirmed successfully',
        booking: booking
      });
    } else {
      res.status(400).json({
        success: false,
        message: 'Payment not successful'
      });
    }
  } catch (error) {
    console.error('Confirm payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to confirm payment'
    });
  }
});

// Process refund for cancelled booking
router.post('/refund', auth, async (req, res) => {
  try {
    const { bookingId } = req.body;
    
    // Get booking details
    const booking = await Booking.findById(bookingId);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is authorized (owner or provider)
    const isOwner = booking.owner.toString() === req.user.id;
    const isProvider = booking.provider.toString() === req.user.id;
    
    if (!isOwner && !isProvider) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to process refund for this booking'
      });
    }

    // Check if booking is paid
    if (booking.paymentStatus !== 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Booking is not paid, cannot refund'
      });
    }

    // Check if already refunded
    if (booking.paymentStatus === 'refunded') {
      return res.status(400).json({
        success: false,
        message: 'Booking is already refunded'
      });
    }

    // Process refund
    const refund = await PaymentService.processRefund(booking.stripePaymentIntentId);
    
    // Update booking with refund information
    await Booking.findByIdAndUpdate(bookingId, {
      paymentStatus: 'refunded',
      refundId: refund.id,
      refundedAt: new Date()
    });

    res.json({
      success: true,
      message: 'Refund processed successfully',
      refundId: refund.id
    });
  } catch (error) {
    console.error('Refund error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process refund'
    });
  }
});

// Get payment status
router.get('/status/:bookingId', auth, async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    const booking = await Booking.findById(bookingId)
      .select('paymentStatus paidAmount serviceCharge finalAmount paidAt refundedAt');
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    res.json({
      success: true,
      payment: {
        status: booking.paymentStatus,
        paidAmount: booking.paidAmount,
        serviceCharge: booking.serviceCharge,
        finalAmount: booking.finalAmount,
        paidAt: booking.paidAt,
        refundedAt: booking.refundedAt
      }
    });
  } catch (error) {
    console.error('Get payment status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get payment status'
    });
  }
});

// Get user's payment methods
router.get('/payment-methods', auth, async (req, res) => {
  try {
    // Get or create Stripe customer
    const customerId = await PaymentService.createOrGetCustomer(req.user);
    
    // Update user with Stripe customer ID if not already set
    if (!req.user.stripeCustomerId) {
      await User.findByIdAndUpdate(req.user.id, { stripeCustomerId: customerId });
    }

    // Get existing payment methods
    let paymentMethods = [];
    try {
      const stripePaymentMethods = await stripe.paymentMethods.list({
        customer: customerId,
        type: 'card',
      });
      paymentMethods = stripePaymentMethods.data.map(pm => ({
        id: pm.id,
        brand: pm.card.brand,
        last4: pm.card.last4,
        expMonth: pm.card.exp_month,
        expYear: pm.card.exp_year,
        isDefault: false
      }));
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      // Continue with empty array
    }

    res.json({
      success: true,
      paymentMethods: paymentMethods,
      customerId: customerId
    });
  } catch (error) {
    console.error('Error getting payment methods:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get payment methods',
      error: error.message
    });
  }
});

module.exports = router;

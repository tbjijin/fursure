const { stripe, STRIPE_CONFIG } = require('../config/stripe');
const Booking = require('../models/Booking');
const StripeConnectService = require('./stripeConnectService');

class PaymentService {
  /**
   * Calculate total amount with service charges
   * @param {number} baseAmount - Base service amount
   * @returns {Object} - { totalAmount, serviceCharge, baseAmount }
   */
  static calculateAmounts(baseAmount) {
    return StripeConnectService.calculateAmounts(baseAmount);
  }

  /**
   * Create a payment intent for a booking
   * @param {Object} bookingData - Booking information
   * @param {string} customerId - Stripe customer ID
   * @returns {Promise<Object>} - Payment intent
   */
  static async createPaymentIntent(bookingData, customerId, providerConnectAccountId = null) {
    try {
      const amounts = this.calculateAmounts(bookingData.totalPrice);
      
      // Debug: Log the booking data to identify cyclic references
      console.log('Creating payment intent for booking:', {
        id: bookingData._id,
        provider: bookingData.provider,
        owner: bookingData.owner,
        totalPrice: bookingData.totalPrice,
        slotCount: bookingData.slotCount,
        providerConnectAccountId
      });
      
      let paymentIntent;
      
      if (providerConnectAccountId) {
        // Use Stripe Connect with application fee
        const result = await StripeConnectService.createPaymentIntentWithFee(
          bookingData, 
          customerId, 
          providerConnectAccountId
        );
        paymentIntent = result.paymentIntent;
      } else {
        // Fallback to regular payment intent (for test bookings)
        paymentIntent = await stripe.paymentIntents.create({
          amount: amounts.totalAmount * 100, // Convert to cents
          currency: STRIPE_CONFIG.currency,
          customer: customerId,
          automatic_payment_methods: STRIPE_CONFIG.automaticPaymentMethods,
          metadata: {
            bookingId: String(bookingData._id),
            providerId: String(bookingData.provider),
            ownerId: String(bookingData.owner),
            baseAmount: String(amounts.baseAmount),
            serviceCharge: String(amounts.serviceCharge),
            slotCount: String(bookingData.slotCount || 1)
          },
          description: `Pet care service: ${bookingData.serviceDetails?.type || bookingData.service}`
        });
      }

      return {
        paymentIntent,
        amounts
      };
    } catch (error) {
      console.error('Error creating payment intent:', error);
      throw error;
    }
  }

  /**
   * Retrieve a payment intent from Stripe
   * @param {string} paymentIntentId - Payment intent ID
   * @returns {Promise<Object>} - Payment intent
   */
  static async retrievePaymentIntent(paymentIntentId) {
    return await stripe.paymentIntents.retrieve(paymentIntentId);
  }

  /**
   * Create or retrieve a Stripe customer
   * @param {Object} user - User information
   * @returns {Promise<string>} - Customer ID
   */
  static async createOrGetCustomer(user) {
    // Check if user already has a Stripe customer ID
    if (user.stripeCustomerId) {
      return user.stripeCustomerId;
    }

    // Create new customer
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.name,
      metadata: {
        userId: user._id
      }
    });

    return customer.id;
  }

  /**
   * Process refund for cancelled booking
   * @param {string} paymentIntentId - Stripe payment intent ID
   * @param {string} reason - Refund reason
   * @returns {Promise<Object>} - Refund object
   */
  static async processRefund(paymentIntentId, reason = 'requested_by_customer') {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    
    if (paymentIntent.status !== 'succeeded') {
      throw new Error('Payment intent not succeeded, cannot refund');
    }

    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
      reason: reason,
      metadata: {
        type: 'booking_cancellation'
      }
    });

    return refund;
  }

  /**
   * Transfer funds to provider (for completed bookings)
   * @param {string} paymentIntentId - Stripe payment intent ID
   * @param {string} providerStripeAccountId - Provider's Stripe account ID
   * @returns {Promise<Object>} - Transfer object
   */
  static async transferToProvider(paymentIntentId, providerStripeAccountId) {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const baseAmount = paymentIntent.metadata.baseAmount;
    
    // Transfer base amount to provider (excluding service charge)
    const transfer = await stripe.transfers.create({
      amount: baseAmount * 100, // Convert to cents
      currency: STRIPE_CONFIG.currency,
      destination: providerStripeAccountId,
      transfer_group: paymentIntentId,
      metadata: {
        type: 'provider_payout',
        bookingId: paymentIntent.metadata.bookingId
      }
    });

    return transfer;
  }

  /**
   * Verify webhook signature
   * @param {string} payload - Raw webhook payload
   * @param {string} signature - Stripe signature header
   * @returns {Object} - Parsed event
   */
  static verifyWebhook(payload, signature) {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      STRIPE_CONFIG.webhookSecret
    );
  }

  /**
   * Handle successful payment
   * @param {Object} paymentIntent - Stripe payment intent
   * @returns {Promise<void>}
   */
  static async handleSuccessfulPayment(paymentIntent) {
    const bookingId = paymentIntent.metadata.bookingId;
    
    // Update booking with payment information
    await Booking.findByIdAndUpdate(bookingId, {
      paymentStatus: 'paid',
      stripePaymentIntentId: paymentIntent.id,
      paidAmount: paymentIntent.amount / 100, // Convert from cents
      paidAt: new Date()
    });
  }

  /**
   * Handle failed payment
   * @param {Object} paymentIntent - Stripe payment intent
   * @returns {Promise<void>}
   */
  static async handleFailedPayment(paymentIntent) {
    const bookingId = paymentIntent.metadata.bookingId;
    
    // Update booking with failed payment status
    await Booking.findByIdAndUpdate(bookingId, {
      paymentStatus: 'failed',
      stripePaymentIntentId: paymentIntent.id
    });
  }
}

module.exports = PaymentService;

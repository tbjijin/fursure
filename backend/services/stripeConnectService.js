const { stripe, STRIPE_CONFIG } = require('../config/stripe');
const User = require('../models/User');

class StripeConnectService {
  /**
   * Create a Stripe Connect account for a provider
   * @param {Object} user - User information
   * @returns {Promise<Object>} - Account and onboarding URL
   */
  static async createConnectAccount(user) {
    try {
      // Create Stripe Connect account
      const account = await stripe.accounts.create({
        type: 'express',
        country: 'BE', // Belgium
        email: user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true }
        },
        business_type: 'individual',
        individual: {
          email: user.email,
          first_name: user.name?.split(' ')[0] || '',
          last_name: user.name?.split(' ').slice(1).join(' ') || ''
        }
      });

      // Create account link for onboarding
      const accountLink = await stripe.accountLinks.create({
        account: account.id,
        refresh_url: `${process.env.FRONTEND_URL}/profile?stripe_refresh=true`,
        return_url: `${process.env.FRONTEND_URL}/profile?stripe_success=true`,
        type: 'account_onboarding'
      });

      // Update user with Stripe Connect account info
      await User.findByIdAndUpdate(user._id, {
        stripeConnectAccountId: account.id,
        stripeConnectAccountStatus: 'pending'
      });

      return {
        accountId: account.id,
        onboardingUrl: accountLink.url,
        accountStatus: 'pending'
      };
    } catch (error) {
      console.error('Error creating Stripe Connect account:', error);
      throw error;
    }
  }

  /**
   * Get Stripe Connect account status
   * @param {string} accountId - Stripe Connect account ID
   * @returns {Promise<Object>} - Account status and capabilities
   */
  static async getAccountStatus(accountId) {
    try {
      const account = await stripe.accounts.retrieve(accountId);
      
      return {
        id: account.id,
        status: account.details_submitted ? 'active' : 'pending',
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        requirements: account.requirements,
        onboardingCompleted: account.details_submitted
      };
    } catch (error) {
      console.error('Error retrieving account status:', error);
      throw error;
    }
  }

  /**
   * Create a payment intent with application fee (for platform)
   * @param {Object} bookingData - Booking information
   * @param {string} customerId - Stripe customer ID
   * @param {string} connectAccountId - Provider's Stripe Connect account ID
   * @returns {Promise<Object>} - Payment intent
   */
  static async createPaymentIntentWithFee(bookingData, customerId, connectAccountId) {
    try {
      const amounts = this.calculateAmounts(bookingData.totalPrice);
      
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amounts.totalAmount * 100, // Convert to cents
        currency: STRIPE_CONFIG.currency,
        customer: customerId,
        automatic_payment_methods: STRIPE_CONFIG.automaticPaymentMethods,
        application_fee_amount: amounts.serviceCharge * 100, // Platform fee
        transfer_data: {
          destination: connectAccountId // Provider's account
        },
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

      return {
        paymentIntent,
        amounts
      };
    } catch (error) {
      console.error('Error creating payment intent with fee:', error);
      throw error;
    }
  }

  /**
   * Calculate amounts with service charges
   * @param {number} baseAmount - Base service amount
   * @returns {Object} - { totalAmount, serviceCharge, baseAmount, providerAmount }
   */
  static calculateAmounts(baseAmount) {
    const serviceCharge = Math.round(baseAmount * STRIPE_CONFIG.applicationFeePercent);
    const providerAmount = baseAmount; // Provider gets the base amount
    const totalAmount = baseAmount + serviceCharge;
    
    return {
      baseAmount,
      serviceCharge,
      providerAmount,
      totalAmount
    };
  }

  /**
   * Create a transfer to provider (alternative to application_fee)
   * @param {string} paymentIntentId - Payment intent ID
   * @param {string} connectAccountId - Provider's account ID
   * @param {number} amount - Amount to transfer (in cents)
   * @returns {Promise<Object>} - Transfer object
   */
  static async createTransfer(paymentIntentId, connectAccountId, amount) {
    try {
      const transfer = await stripe.transfers.create({
        amount: amount,
        currency: STRIPE_CONFIG.currency,
        destination: connectAccountId,
        transfer_group: paymentIntentId
      });

      return transfer;
    } catch (error) {
      console.error('Error creating transfer:', error);
      throw error;
    }
  }

  /**
   * Get dashboard link for provider
   * @param {string} accountId - Stripe Connect account ID
   * @returns {Promise<string>} - Dashboard URL
   */
  static async getDashboardLink(accountId) {
    try {
      const link = await stripe.accounts.createLoginLink(accountId);
      return link.url;
    } catch (error) {
      console.error('Error creating dashboard link:', error);
      throw error;
    }
  }
}

module.exports = StripeConnectService;

const { stripe, STRIPE_CONFIG } = require('../config/stripe');
const User = require('../models/User');

class StripeExpressService {
  /**
   * Create a Stripe Express account for a provider
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Account and session details
   */
  static async createExpressAccount(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      if (user.role !== 'provider') {
        throw new Error('Only providers can create Stripe accounts');
      }

      // Auto-detect country from user location or default to Belgium
      const country = this.detectCountry(user.location) || 'BE';

      // Create Stripe Express account with EU marketplace requirements
      const account = await stripe.accounts.create({
        type: 'express',
        country: country,
        email: user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true }
        },
        business_type: 'individual',
        individual: {
          email: user.email,
          first_name: user.name?.split(' ')[0] || 'Provider',
          last_name: user.name?.split(' ').slice(1).join(' ') || 'User',
          phone: user.phone || ''
        },
        business_profile: {
          name: `${user.name}'s Pet Care Services`,
          support_email: user.email
        },
        settings: {
          payouts: {
            schedule: {
              interval: 'weekly',
              weekly_anchor: 'friday'
            }
          }
        },
        metadata: {
          userId: userId,
          platform: 'fursure'
        }
      });

      // For embedded onboarding with Express accounts, we need to create an Account Session
      // This is required for the account-onboarding component to work
      const accountSession = await stripe.accountSessions.create({
        account: account.id,
        components: {
          account_onboarding: {
            enabled: true
          }
        }
      });

      // Update user with Stripe account info
      await User.findByIdAndUpdate(userId, {
        stripeAccountId: account.id,
        paymentStatus: 'pending_onboarding',
        lastStripeUpdate: new Date()
      });

      return {
        success: true,
        accountId: account.id,
        clientSecret: accountSession.client_secret, // Return the actual client secret from Account Session
        accountStatus: 'pending_onboarding'
      };
    } catch (error) {
      console.error('Error creating Stripe Express account:', error);
      throw error;
    }
  }

  /**
   * Create an account session for embedded onboarding
   * @param {string} accountId - Stripe account ID
   * @returns {Promise<Object>} - Account session with client secret
   */
  static async createAccountSession(accountId) {
    try {
      // Create an Account Session for embedded onboarding
      const accountSession = await stripe.accountSessions.create({
        account: accountId,
        components: {
          account_onboarding: {
            enabled: true
          }
        }
      });

      return {
        success: true,
        clientSecret: accountSession.client_secret,
        accountId: accountId
      };
    } catch (error) {
      console.error('Error creating account session:', error);
      throw error;
    }
  }

  /**
   * Get Stripe account status for a user
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Account status and requirements
   */
  static async getAccountStatus(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      if (!user.stripeAccountId) {
        return {
          success: true,
          hasAccount: false,
          accountStatus: 'not_created',
          chargesEnabled: false,
          payoutsEnabled: false,
          requirements: {
            currently_due: [],
            eventually_due: [],
            past_due: []
          },
          accountSettings: {
            country: 'BE',
            currency: 'eur',
            payoutSchedule: 'weekly'
          }
        };
      }

      // Fetch account from Stripe
      const account = await stripe.accounts.retrieve(user.stripeAccountId);

      // Update user with latest status
      const updatedUser = await User.findByIdAndUpdate(userId, {
        paymentStatus: this.mapStripeStatus(account),
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        stripeConnectRequirements: {
          currently_due: account.requirements?.currently_due || [],
          eventually_due: account.requirements?.eventually_due || [],
          past_due: account.requirements?.past_due || []
        },
        lastStripeUpdate: new Date()
      }, { new: true });

      return {
        success: true,
        hasAccount: true,
        accountId: account.id,
        status: this.mapStripeStatus(account),
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        requirements: {
          currently_due: account.requirements?.currently_due || [],
          eventually_due: account.requirements?.eventually_due || [],
          past_due: account.requirements?.past_due || []
        },
        accountSettings: {
          country: account.country,
          currency: account.default_currency || 'eur',
          payoutSchedule: account.settings?.payouts?.schedule?.interval || 'weekly'
        }
      };
    } catch (error) {
      console.error('Error getting account status:', error);
      throw error;
    }
  }

  /**
   * Map Stripe account status to our internal status
   * @param {Object} account - Stripe account object
   * @returns {string} - Internal status
   */
  static mapStripeStatus(account) {
    if (!account.details_submitted) {
      return 'pending_onboarding';
    }
    
    if (account.requirements?.currently_due?.length > 0) {
      return 'information_required';
    }
    
    if (account.requirements?.eventually_due?.length > 0) {
      return 'pending_verification';
    }
    
    if (account.charges_enabled && account.payouts_enabled) {
      return 'active';
    }
    
    return 'pending_verification';
  }

  /**
   * Detect country from user location
   * @param {string} location - User location string
   * @returns {string|null} - Country code or null
   */
  static detectCountry(location) {
    if (!location) return null;
    
    const locationLower = location.toLowerCase();
    
    // Simple country detection based on location string
    if (locationLower.includes('belgium') || locationLower.includes('belgique')) return 'BE';
    if (locationLower.includes('france')) return 'FR';
    if (locationLower.includes('germany') || locationLower.includes('deutschland')) return 'DE';
    if (locationLower.includes('netherlands') || locationLower.includes('nederland')) return 'NL';
    if (locationLower.includes('spain') || locationLower.includes('españa')) return 'ES';
    if (locationLower.includes('italy') || locationLower.includes('italia')) return 'IT';
    if (locationLower.includes('united kingdom') || locationLower.includes('uk')) return 'GB';
    if (locationLower.includes('united states') || locationLower.includes('usa')) return 'US';
    
    return null;
  }

  /**
   * Authorize payment (authorization-then-capture flow)
   * @param {string} bookingId - Booking ID
   * @param {number} amount - Amount in euros
   * @param {string} currency - Currency (default: eur)
   * @returns {Promise<Object>} - Payment intent for authorization
   */
  static async authorizePayment(bookingId, amount, currency = 'eur') {
    try {
      // Get booking details
      const Booking = require('../models/Booking');
      const booking = await Booking.findById(bookingId).populate('provider owner');
      
      if (!booking) {
        throw new Error('Booking not found');
      }

      // Get provider's Stripe account
      const provider = booking.provider;
      if (!provider.stripeAccountId) {
        throw new Error('Provider does not have a Stripe account');
      }

      if (provider.paymentStatus !== 'active') {
        throw new Error('Provider account is not active for payments');
      }

      // Get owner's Stripe customer
      const owner = booking.owner;
      if (!owner.stripeCustomerId) {
        throw new Error('Owner does not have a Stripe customer account');
      }

      const amounts = this.calculateAmounts(amount);
      
      // Create PaymentIntent with manual capture
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amounts.totalAmount * 100), // Convert to cents
        currency: currency,
        customer: owner.stripeCustomerId,
        capture_method: 'manual', // Authorization-then-capture
        application_fee_amount: Math.round(amounts.serviceCharge * 100), // Platform fee
        transfer_data: {
          destination: provider.stripeAccountId // Provider's account
        },
        metadata: {
          bookingId: String(bookingId),
          providerId: String(provider._id),
          ownerId: String(owner._id),
          baseAmount: String(amounts.baseAmount),
          serviceCharge: String(amounts.serviceCharge),
          slotCount: String(booking.slotCount || 1)
        },
        description: `Pet care service: ${booking.serviceDetails?.type || booking.service}`
      });

      // Update booking with payment intent
      await Booking.findByIdAndUpdate(bookingId, {
        paymentIntentId: paymentIntent.id,
        paymentStatus: 'authorized',
        authorizedAmount: amounts.totalAmount,
        platformFee: amounts.serviceCharge,
        providerAmount: amounts.baseAmount
      });

      return {
        success: true,
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        amounts: amounts
      };
    } catch (error) {
      console.error('Error authorizing payment:', error);
      throw error;
    }
  }

  /**
   * Capture authorized payment
   * @param {string} paymentIntentId - Payment intent ID
   * @returns {Promise<Object>} - Capture result
   */
  static async capturePayment(paymentIntentId) {
    try {
      // Capture the payment intent
      const paymentIntent = await stripe.paymentIntents.capture(paymentIntentId);

      // Update booking status
      const Booking = require('../models/Booking');
      const booking = await Booking.findOne({ paymentIntentId }).populate('provider owner');
      
      if (booking) {
        await Booking.findByIdAndUpdate(booking._id, {
          paymentStatus: 'captured',
          captureDate: new Date()
        });

        // Update provider's released funds
        const provider = booking.provider;
        const platformFee = booking.platformFee || 0;
        const providerAmount = booking.providerAmount || 0;

        await User.findByIdAndUpdate(provider._id, {
          $inc: {
            pendingReleaseTotal: -providerAmount,
            releasedProviderTotal: providerAmount,
            releasedPlatformTotal: platformFee
          }
        });

        console.log(`Payment captured for booking ${booking._id}: Provider gets €${providerAmount}, Platform gets €${platformFee}`);
      }

      return {
        success: true,
        paymentIntent: paymentIntent,
        captured: true
      };
    } catch (error) {
      console.error('Error capturing payment:', error);
      throw error;
    }
  }

  /**
   * Create a payment intent with application fee (legacy method)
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

  /**
   * Update payout schedule for a provider
   * @param {string} userId - User ID
   * @param {string} schedule - Payout schedule (delay_1d, delay_2d, delay_5d, weekly)
   * @returns {Promise<Object>} - Update result
   */
  static async updatePayoutSchedule(userId, schedule) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.stripeAccountId) {
        throw new Error('User or Stripe account not found');
      }

      // Map schedule values to Stripe format
      let stripeSchedule;
      switch (schedule) {
        case 'delay_1d':
          stripeSchedule = { interval: 'daily', delay_days: 1 };
          break;
        case 'delay_2d':
          stripeSchedule = { interval: 'daily', delay_days: 2 };
          break;
        case 'delay_5d':
          stripeSchedule = { interval: 'daily', delay_days: 5 };
          break;
        case 'weekly':
          stripeSchedule = { interval: 'weekly', weekly_anchor: 'friday' };
          break;
        default:
          throw new Error('Invalid payout schedule');
      }

      // Update Stripe account settings
      await stripe.accounts.update(user.stripeAccountId, {
        settings: {
          payouts: {
            schedule: stripeSchedule
          }
        }
      });

      return {
        success: true,
        message: 'Payout schedule updated successfully',
        schedule: stripeSchedule
      };
    } catch (error) {
      console.error('Error updating payout schedule:', error);
      throw error;
    }
  }

  /**
   * Create instant payout for a provider
   * @param {string} userId - User ID
   * @param {number} amount - Amount to payout
   * @returns {Promise<Object>} - Payout result
   */
  static async createInstantPayout(userId, amount) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.stripeAccountId) {
        throw new Error('User or Stripe account not found');
      }

      // Check if user has enough available balance
      if (user.releasedProviderTotal < amount) {
        throw new Error('Insufficient available balance for instant payout');
      }

      // Create instant payout via Stripe
      const payout = await stripe.payouts.create({
        amount: Math.round(amount * 100), // Convert to cents
        currency: 'eur',
        destination: user.stripeAccountId,
        method: 'instant'
      });

      // Update user's available balance
      await User.findByIdAndUpdate(userId, {
        $inc: { releasedProviderTotal: -amount }
      });

      return {
        success: true,
        message: 'Instant payout created successfully',
        payoutId: payout.id,
        amount: amount,
        fee: amount * 0.01, // 1% fee
        estimatedArrival: 'Within minutes'
      };
    } catch (error) {
      console.error('Error creating instant payout:', error);
      throw error;
    }
  }
}

module.exports = StripeExpressService;

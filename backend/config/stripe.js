// Lazy initialization of Stripe
let stripe = null;

const getStripe = () => {
  if (!stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error('STRIPE_SECRET_KEY environment variable is required');
    }
    stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  }
  return stripe;
};

// Stripe configuration for FurSure platform
const STRIPE_CONFIG = {
  // FurSure's Stripe publishable key (for frontend)
  publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
  
  // FurSure's webhook endpoint secret (for webhook verification)
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || null,
  
  // Platform fee percentage (15% goes to FurSure)
  applicationFeePercent: 0.15,
  
  // Currency
  currency: 'eur', // Euro for Belgium/Europe
  
  // Automatic payment methods (modern approach - includes cards and other methods)
  automaticPaymentMethods: {
    enabled: true,
  }
};

module.exports = {
  get stripe() {
    return getStripe();
  },
  STRIPE_CONFIG
};

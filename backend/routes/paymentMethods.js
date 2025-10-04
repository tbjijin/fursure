const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const { stripe } = require('../config/stripe');

// Get all payment methods for a user
router.get('/payment-methods', auth, async (req, res) => {
  try {
    console.log('=== Fetch payment methods endpoint called ===');
    console.log('User ID:', req.user.id);
    const user = await User.findById(req.user.id);
    console.log('User found:', user ? 'yes' : 'no');
    console.log('User stripeCustomerId:', user?.stripeCustomerId);
    
    if (!user.stripeCustomerId) {
      console.log('No Stripe customer ID, returning empty array');
      return res.json({ success: true, data: [] });
    }

    // Retrieve payment methods from Stripe
    console.log('Fetching payment methods from Stripe for customer:', user.stripeCustomerId);
    const paymentMethods = await stripe.paymentMethods.list({
      customer: user.stripeCustomerId,
      type: 'card',
    });
    console.log('Raw payment methods from Stripe:', paymentMethods.data.length);

    // Format payment methods for frontend
    const formattedMethods = paymentMethods.data
      .filter(pm => pm.card && pm.card.brand && pm.card.last4) // Only include valid card data
      .map(pm => ({
        id: pm.id,
        brand: pm.card.brand,
        last4: pm.card.last4,
        expMonth: pm.card.exp_month,
        expYear: pm.card.exp_year,
        isDefault: false // TODO: Implement default payment method logic
      }));

    console.log('Sending formatted payment methods to frontend:', formattedMethods);
    res.json({ success: true, data: formattedMethods });
  } catch (error) {
    console.error('Error fetching payment methods:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch payment methods' });
  }
});

// Save a new payment method
router.post('/save-payment-method', auth, async (req, res) => {
  try {
    console.log('=== Save payment method endpoint called ===');
    const { paymentMethodId } = req.body;
    console.log('Payment method ID:', paymentMethodId);
    console.log('User ID:', req.user.id);
    
    if (!paymentMethodId) {
      return res.status(400).json({ success: false, message: 'Payment method ID is required' });
    }

    const user = await User.findById(req.user.id);
    console.log('User found:', user ? 'yes' : 'no');
    console.log('User stripeCustomerId:', user?.stripeCustomerId);
    
    // Create or get Stripe customer
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      console.log('Creating new Stripe customer...');
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: {
          userId: user._id.toString()
        }
      });
      
      customerId = customer.id;
      console.log('Created Stripe customer:', customerId);
      user.stripeCustomerId = customerId;
      await user.save();
      console.log('Updated user with Stripe customer ID');
    } else {
      console.log('Using existing Stripe customer:', customerId);
    }

    // Attach payment method to customer
    console.log('Attaching payment method to customer...');
    await stripe.paymentMethods.attach(paymentMethodId, {
      customer: customerId,
    });
    console.log('Payment method attached successfully');

    // Retrieve the payment method details
    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
    console.log('Retrieved payment method from Stripe:', paymentMethod);

    // Format for frontend
    const formattedMethod = {
      id: paymentMethod.id,
      brand: paymentMethod.card.brand,
      last4: paymentMethod.card.last4,
      expMonth: paymentMethod.card.exp_month,
      expYear: paymentMethod.card.exp_year,
      isDefault: false
    };

    console.log('Sending formatted payment method to frontend:', formattedMethod);
    res.json({ success: true, data: formattedMethod });
  } catch (error) {
    console.error('Error saving payment method:', error);
    res.status(500).json({ success: false, message: 'Failed to save payment method' });
  }
});

// Delete a payment method
router.delete('/payment-methods/:paymentMethodId', auth, async (req, res) => {
  try {
    const { paymentMethodId } = req.params;
    
    // Detach payment method from customer
    await stripe.paymentMethods.detach(paymentMethodId);

    res.json({ success: true, message: 'Payment method deleted successfully' });
  } catch (error) {
    console.error('Error deleting payment method:', error);
    res.status(500).json({ success: false, message: 'Failed to delete payment method' });
  }
});

// Set default payment method
router.post('/payment-methods/:paymentMethodId/set-default', auth, async (req, res) => {
  try {
    const { paymentMethodId } = req.params;
    const user = await User.findById(req.user.id);
    
    if (!user.stripeCustomerId) {
      return res.status(400).json({ success: false, message: 'No customer found' });
    }

    // Update customer's default payment method
    await stripe.customers.update(user.stripeCustomerId, {
      invoice_settings: {
        default_payment_method: paymentMethodId,
      },
    });

    res.json({ success: true, message: 'Default payment method updated' });
  } catch (error) {
    console.error('Error setting default payment method:', error);
    res.status(500).json({ success: false, message: 'Failed to set default payment method' });
  }
});

module.exports = router;

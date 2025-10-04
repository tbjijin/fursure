const express = require('express');
const router = express.Router();
const PaymentService = require('../services/paymentService');
const User = require('../models/User');
const { stripe } = require('../config/stripe');
const EmailService = require('../services/emailService');

// Stripe webhook endpoint
router.post('/stripe', express.raw({ type: 'application/json' }), (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    // Skip signature verification in development if no signature provided
    if (process.env.NODE_ENV !== 'production' && !sig) {
      console.log('Development mode: Skipping webhook signature verification');
      event = JSON.parse(req.body);
    } else if (process.env.NODE_ENV !== 'production') {
      // In development, try to parse even if signature verification fails
      console.log('Development mode: Attempting to parse webhook despite signature issues');
      try {
        event = PaymentService.verifyWebhook(req.body, sig);
      } catch (verifyError) {
        console.log('Signature verification failed, parsing as JSON:', verifyError.message);
        event = JSON.parse(req.body);
      }
    } else {
      event = PaymentService.verifyWebhook(req.body, sig);
    }
  } catch (err) {
    console.error('Webhook processing failed:', err.message);
    // In development, try to continue anyway
    if (process.env.NODE_ENV !== 'production') {
      try {
        event = JSON.parse(req.body);
        console.log('Successfully parsed webhook as JSON in development mode');
      } catch (parseError) {
        console.error('Failed to parse webhook as JSON:', parseError.message);
        // Even if parsing fails, return success to prevent webhook retries
        return res.status(200).json({ received: true, error: 'Parse failed but acknowledged' });
      }
    } else {
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
  }

  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      handlePaymentSucceeded(event.data.object);
      break;
    case 'payment_intent.payment_failed':
      handlePaymentFailed(event.data.object);
      break;
    case 'payment_intent.captured':
      handlePaymentCaptured(event.data.object);
      break;
    case 'charge.dispute.created':
      handleDisputeCreated(event.data.object);
      break;
    case 'account.updated':
      handleAccountUpdated(event.data.object);
      break;
    case 'capability.updated':
      handleCapabilityUpdated(event.data.object);
      break;
    case 'person.updated':
      handlePersonUpdated(event.data.object);
      break;
    case 'account.application.authorized':
      handleAccountApplicationAuthorized(event.data.object);
      break;
    case 'person.created':
      handlePersonCreated(event.data.object);
      break;
    case 'account.external_account.created':
      handleExternalAccountCreated(event.data.object);
      break;
    case 'customer.created':
      handleCustomerCreated(event.data.object);
      break;
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  res.json({ received: true });
});

// Helper function to map Stripe account status to our internal status
function mapStripeStatus(account) {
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

async function handlePaymentSucceeded(paymentIntent) {
  try {
    console.log('Payment succeeded:', paymentIntent.id);
    await PaymentService.handleSuccessfulPayment(paymentIntent);
  } catch (error) {
    console.error('Error handling successful payment:', error);
  }
}

async function handlePaymentFailed(paymentIntent) {
  try {
    console.log('Payment failed:', paymentIntent.id);
    await PaymentService.handleFailedPayment(paymentIntent);
  } catch (error) {
    console.error('Error handling failed payment:', error);
  }
}

async function handlePaymentCaptured(paymentIntent) {
  try {
    console.log('Payment captured:', paymentIntent.id);
    
    // Find booking by payment intent ID
    const Booking = require('../models/Booking');
    const booking = await Booking.findOne({ paymentIntentId: paymentIntent.id }).populate('provider owner');
    
    if (booking) {
      // Update booking status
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
      
      // Emit real-time notification
      const io = require('../server').io;
      if (io) {
        io.to(`user-${provider._id}`).emit('payment-captured', {
          bookingId: booking._id,
          amount: providerAmount,
          platformFee: platformFee
        });
      }

      // Send email notification for payment captured
      const emailResult = await EmailService.sendPaymentCapturedEmail(provider, booking, providerAmount);
      if (emailResult.success) {
        console.log(`Sent payment captured email to provider ${provider._id}`);
      } else {
        console.log(`Failed to send payment captured email to provider ${provider._id}: ${emailResult.error}`);
      }
    }
  } catch (error) {
    console.error('Error handling payment captured:', error);
  }
}

async function handleDisputeCreated(dispute) {
  try {
    console.log('Dispute created:', dispute.id);
    // Handle dispute logic here
    // You might want to notify admins or take specific actions
  } catch (error) {
    console.error('Error handling dispute:', error);
  }
}

async function handleAccountUpdated(account) {
  try {
    console.log('Stripe Connect account updated:', account.id);
    
    // Find user with this Stripe Connect account ID
    const user = await User.findOne({ stripeAccountId: account.id });
    
    if (user) {
      // Map Stripe status to our internal status
      const status = mapStripeStatus(account);
      
      // Update user's Stripe Connect status
      await User.findByIdAndUpdate(user._id, {
        paymentStatus: status,
        chargesEnabled: account.charges_enabled || false,
        payoutsEnabled: account.payouts_enabled || false,
        stripeConnectRequirements: {
          currently_due: account.requirements?.currently_due || [],
          eventually_due: account.requirements?.eventually_due || [],
          past_due: account.requirements?.past_due || []
        },
        lastStripeUpdate: new Date()
      });
      
      console.log(`Updated Stripe Connect status for user ${user._id}:`, {
        status: status,
        chargesEnabled: account.charges_enabled || false,
        payoutsEnabled: account.payouts_enabled || false,
        requirements: account.requirements
      });

      // Emit real-time notification for payment status update
      const io = require('../server').io;
      if (io) {
        io.to(`user-${user._id}`).emit('payment_status_updated', {
          userId: user._id,
          status: status,
          chargesEnabled: account.charges_enabled || false,
          payoutsEnabled: account.payouts_enabled || false,
          requirements: account.requirements
        });
        console.log(`Emitted payment_status_updated to user-${user._id}`);
      }

      // Send email notification based on status
      if (status === 'active') {
        const emailResult = await EmailService.sendAccountActivatedEmail(user);
        if (emailResult.success) {
          console.log(`Sent account activation email to user ${user._id}`);
        } else {
          console.log(`Failed to send account activation email to user ${user._id}: ${emailResult.error}`);
        }
      } else if (status === 'information_required') {
        const emailResult = await EmailService.sendInformationRequiredEmail(user);
        if (emailResult.success) {
          console.log(`Sent information required email to user ${user._id}`);
        } else {
          console.log(`Failed to send information required email to user ${user._id}: ${emailResult.error}`);
        }
      }
    }
  } catch (error) {
    console.error('Error handling account update:', error);
  }
}

async function handleCapabilityUpdated(capability) {
  try {
    console.log('Stripe Connect capability updated:', capability.id);
    
    // Find user with this Stripe Connect account ID
    const user = await User.findOne({ stripeAccountId: capability.account });
    
    if (user) {
      // Get updated account details
      const account = await stripe.accounts.retrieve(capability.account);
      
      // Update user's capabilities
      await User.findByIdAndUpdate(user._id, {
        chargesEnabled: account.charges_enabled || false,
        payoutsEnabled: account.payouts_enabled || false,
        paymentStatus: mapStripeStatus(account)
      });
      
      console.log(`Updated capabilities for user ${user._id}:`, {
        chargesEnabled: account.charges_enabled || false,
        payoutsEnabled: account.payouts_enabled || false
      });

      // Emit real-time notification for payment status update
      const io = require('../server').io;
      if (io) {
        io.to(`user-${user._id}`).emit('payment_status_updated', {
          userId: user._id,
          status: mapStripeStatus(account),
          chargesEnabled: account.charges_enabled || false,
          payoutsEnabled: account.payouts_enabled || false,
          requirements: account.requirements
        });
        console.log(`Emitted payment_status_updated to user-${user._id} (capability update)`);
      }
    }
  } catch (error) {
    console.error('Error handling capability update:', error);
  }
}

async function handleAccountApplicationAuthorized(application) {
  try {
    console.log('Stripe Connect account application authorized:', application.id);
    // This event indicates the account has been authorized by Stripe
    // We can update the account status if needed
  } catch (error) {
    console.error('Error handling account application authorized:', error);
  }
}

async function handlePersonCreated(person) {
  try {
    console.log('Stripe Connect person created:', person.id);
    // This event indicates a person was created for the Connect account
    // Usually happens during account setup
  } catch (error) {
    console.error('Error handling person created:', error);
  }
}

async function handlePersonUpdated(person) {
  try {
    console.log('Stripe Connect person updated:', person.id);
    
    // Find user with this Stripe Connect account ID
    const user = await User.findOne({ stripeAccountId: person.account });
    
    if (user) {
      // Get updated account details to refresh status
      const account = await stripe.accounts.retrieve(person.account);
      const status = mapStripeStatus(account);
      
      // Update user's Stripe Connect status
      await User.findByIdAndUpdate(user._id, {
        paymentStatus: status,
        stripeConnectRequirements: {
          currently_due: account.requirements?.currently_due || [],
          eventually_due: account.requirements?.eventually_due || [],
          past_due: account.requirements?.past_due || []
        },
        lastStripeUpdate: new Date()
      });
      
      console.log(`Updated Stripe Connect status for user ${user._id} after person update:`, {
        status: status,
        requirements: account.requirements
      });
    }
  } catch (error) {
    console.error('Error handling person updated:', error);
  }
}

async function handleExternalAccountCreated(externalAccount) {
  try {
    console.log('Stripe Connect external account created:', externalAccount.id);
    // This event indicates a bank account was added to the Connect account
    // We can update the account status if needed
    const user = await User.findOne({ stripeAccountId: externalAccount.account });
    if (user) {
      console.log(`External account created for user ${user._id}`);
      // The account status will be updated by the account.updated event
    }
  } catch (error) {
    console.error('Error handling external account created:', error);
  }
}

async function handleCustomerCreated(customer) {
  try {
    console.log('Stripe customer created:', customer.id);
    // Update user with the Stripe customer ID if we can find them
    const user = await User.findOne({ email: customer.email });
    if (user && !user.stripeCustomerId) {
      user.stripeCustomerId = customer.id;
      await user.save();
      console.log(`Updated user ${user._id} with Stripe customer ID ${customer.id}`);
    }
  } catch (error) {
    console.error('Error handling customer created:', error);
  }
}

module.exports = router;

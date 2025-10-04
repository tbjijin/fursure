# Stripe Payment Integration Guide

## Overview
This guide explains how to integrate Stripe payments into the pet care app. The system includes:
- 15% service charge on all bookings
- Payment processing with Stripe Elements
- Automatic refunds for cancelled bookings
- Provider payouts for completed services

## Backend Setup

### 1. Environment Variables
Add these to your `.env` file:

```env
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_51S5vM03Em8aWAuGRAGtlkVEUpZLtNCYONl9qRh1KMH5lODMjqajxOgn0fXLsddIFZIP31iQFzIFruelnRZ5Q7QCb009mcpI3Ps
STRIPE_PUBLISHABLE_KEY=pk_test_51S5vM03Em8aWAuGRI7c17U5OjC9qEYLQZjCeaPTfAxVt2kqOsqG6pjoMHXP4eFyKFvU9OyusT3kyOo4NPNdfQ5cY00cK02n8Ga



### 3. Database Changes
The following fields have been added to models:

**Booking Model:**
- `serviceCharge`: 15% service charge amount
- `finalAmount`: Total amount including service charge
- `paymentStatus`: pending/paid/failed/refunded
- `stripePaymentIntentId`: Stripe payment intent ID
- `stripeCustomerId`: Stripe customer ID
- `paidAmount`: Amount actually paid
- `paidAt`: Payment timestamp
- `refundedAt`: Refund timestamp
- `refundId`: Stripe refund ID

**User Model:**
- `stripeCustomerId`: Stripe customer ID for payment processing

## Frontend Setup

### 1. Environment Variables
Add to your `.env` file:

```env
REACT_APP_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key_here
```

### 2. Payment Flow
1. User selects service and time slots
2. Clicks "Book Now" → Payment modal opens
3. Payment modal shows:
   - Service details
   - Base price
   - 15% service charge
   - Total amount
   - Stripe card input
4. User enters card details and pays
5. On successful payment:
   - Booking is created with `paymentStatus: 'paid'`
   - User sees success message
   - Provider receives notification

## API Endpoints

### Payment Routes (`/api/payments`)

**POST /create-payment-intent**
- Creates Stripe payment intent
- Calculates service charges
- Returns client secret for frontend

**POST /confirm-payment**
- Confirms successful payment
- Updates booking status

**POST /refund**
- Processes refunds for cancelled bookings
- Updates booking status to 'refunded'

**GET /status/:bookingId**
- Returns payment status for a booking

### Webhook Routes (`/api/webhooks`)

**POST /stripe**
- Handles Stripe webhook events
- Updates payment statuses automatically

## Payment Flow Details

### 1. Booking Creation
```
User clicks "Book Now"
↓
Payment modal opens with calculated amounts
↓
User enters card details
↓
Stripe processes payment
↓
Payment successful → Booking created with paid status
↓
Provider receives notification
```

### 2. Service Charges
- Base service price: €50
- Service charge (15%): €7.50
- Total amount: €57.50
- Provider receives: €50
- Platform keeps: €7.50

### 3. Refunds
- Full refund if cancelled before service date
- Automatic refund processing via Stripe API
- Booking status updated to 'refunded'

### 4. Provider Payouts
- Currently manual process
- Can be automated with Stripe Connect for direct payouts
- Provider receives base amount (excluding service charge)

## Testing

### Test Cards
Use these Stripe test cards:
- Success: `4242 4242 4242 4242`
- Decline: `4000 0000 0000 0002`
- Requires authentication: `4000 0025 0000 3155`

### Test Scenarios
1. **Successful Payment**: Use test card 4242 4242 4242 4242
2. **Failed Payment**: Use test card 4000 0000 0000 0002
3. **Refund**: Cancel a paid booking to test refund flow

## Security Considerations

1. **Never expose secret keys** in frontend code
2. **Verify webhook signatures** to ensure requests are from Stripe
3. **Use HTTPS** in production
4. **Validate payment amounts** on backend before processing
5. **Log all payment events** for audit trail

## Production Deployment

1. Replace test keys with live keys
2. Update webhook URL to production domain
3. Set up proper error monitoring
4. Configure Stripe Connect for provider payouts
5. Implement proper logging and analytics

## Troubleshooting

### Common Issues
1. **Webhook not receiving events**: Check URL and signature verification
2. **Payment failing**: Verify API keys and card details
3. **Refund not processing**: Check payment intent status
4. **CORS errors**: Ensure Stripe domains are allowed

### Debug Steps
1. Check Stripe dashboard for payment intents
2. Verify webhook events in Stripe dashboard
3. Check server logs for error messages
4. Test with Stripe CLI for local development

## Next Steps

1. **Stripe Connect**: Set up for direct provider payouts
2. **Subscription Model**: For recurring services
3. **Multi-currency**: Support different currencies
4. **Payment Methods**: Add more payment options (Apple Pay, Google Pay)
5. **Analytics**: Track payment metrics and success rates

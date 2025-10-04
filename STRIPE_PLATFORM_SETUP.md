# FurSure Stripe Platform Setup Guide

## 🏢 Setting Up FurSure's Stripe Account

### Step 1: Create FurSure's Stripe Account

1. **Go to [stripe.com](https://stripe.com)**
2. **Click "Start now"** and create an account
3. **Use FurSure's business information:**
   - Business name: "FurSure" (or your actual business name)
   - Business type: "Marketplace" or "Platform"
   - Country: Belgium (or your country)
   - Business address: Your actual business address

### Step 2: Complete Business Verification

1. **Provide required documents:**
   - Business registration documents
   - Tax identification number
   - Bank account information
   - Identity verification for business owners

2. **Wait for approval** (usually 1-2 business days)

### Step 3: Enable Stripe Connect

1. **Go to Stripe Dashboard** → **Connect** → **Settings**
2. **Enable Connect** for your platform
3. **Configure Connect settings:**
   - Platform name: "FurSure"
   - Platform website: Your domain
   - Platform description: "Pet care marketplace"

### Step 4: Get API Keys

1. **Go to Stripe Dashboard** → **Developers** → **API keys**
2. **Copy your keys:**
   - Publishable key (starts with `pk_`)
   - Secret key (starts with `sk_`)

### Step 5: Set Up Webhooks

1. **Go to Stripe Dashboard** → **Developers** → **Webhooks**
2. **Add endpoint:** `https://your-domain.com/api/webhooks/stripe`
3. **Select events:**
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `account.updated` (for Connect accounts)
4. **Copy webhook secret** (starts with `whsec_`)

### Step 6: Update Environment Variables

Add these to your `.env` file:

```bash
# FurSure's Stripe Account (Platform)
STRIPE_SECRET_KEY=sk_live_your_secret_key_here
STRIPE_PUBLISHABLE_KEY=pk_live_your_publishable_key_here
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret_here

# Frontend URL
FRONTEND_URL=https://your-fursure-domain.com
```

## 💰 How Money Flows

### Payment Flow:
1. **Pet Owner pays €100** for a service
2. **FurSure keeps €15** (15% platform fee)
3. **Provider receives €85** (85% service fee)

### Stripe Connect Benefits:
- **Automatic fee collection** - No manual transfers needed
- **Compliance handled** - Stripe manages tax reporting
- **Secure payments** - PCI compliance built-in
- **Global reach** - Supports international providers

## 🔧 Testing Setup

### Test Mode:
- Use test keys (start with `sk_test_` and `pk_test_`)
- Test with Stripe's test card numbers
- No real money involved

### Live Mode:
- Use live keys (start with `sk_live_` and `pk_live_`)
- Real money transactions
- Requires business verification

## 📋 Required Information for FurSure Account

### Business Details:
- Legal business name
- Business registration number
- Tax ID/VAT number
- Business address
- Business phone number
- Business website

### Bank Account:
- Bank account number
- Routing number (if applicable)
- Account holder name (must match business name)

### Identity Verification:
- Government-issued ID
- Proof of address
- Business registration documents

## 🚀 Going Live Checklist

- [ ] Business verification completed
- [ ] Bank account connected
- [ ] Webhooks configured
- [ ] Test payments working
- [ ] Connect accounts working
- [ ] Legal terms accepted
- [ ] Privacy policy updated
- [ ] Terms of service updated

## 📞 Support

- **Stripe Support:** [support.stripe.com](https://support.stripe.com)
- **Stripe Connect Docs:** [stripe.com/docs/connect](https://stripe.com/docs/connect)
- **Stripe Dashboard:** [dashboard.stripe.com](https://dashboard.stripe.com)

## ⚠️ Important Notes

1. **Never share your secret keys** - Keep them secure
2. **Use environment variables** - Don't hardcode keys
3. **Test thoroughly** - Use test mode before going live
4. **Monitor transactions** - Check Stripe Dashboard regularly
5. **Stay compliant** - Follow local regulations

## 🔄 Next Steps

1. Set up FurSure's Stripe account
2. Update your `.env` file with the new keys
3. Test the payment flow
4. Deploy to production
5. Monitor transactions and payouts

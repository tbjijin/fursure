const nodemailer = require('nodemailer');

class EmailService {
  constructor() {
    // Check if email configuration is available
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.warn('Email service not configured: SMTP_USER and SMTP_PASS environment variables are required');
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  async sendEmail(to, subject, html, text) {
    try {
      // Check if email service is configured
      if (!this.transporter) {
        console.log('Email service not configured, skipping email send');
        return { success: false, error: 'Email service not configured' };
      }

      const mailOptions = {
        from: process.env.SMTP_FROM || 'noreply@fursure.com',
        to,
        subject,
        html,
        text
      };

      const result = await this.transporter.sendMail(mailOptions);
      console.log('Email sent successfully:', result.messageId);
      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error('Error sending email:', error);
      return { success: false, error: error.message };
    }
  }

  // Check if user wants to receive email notifications
  shouldSendEmail(user, emailType) {
    if (!user.communicationPreferences) {
      return true; // Default to sending if preferences not set
    }

    const prefs = user.communicationPreferences;
    
    switch (emailType) {
      case 'payment':
        return prefs.emailNotifications && prefs.paymentUpdates;
      case 'booking':
        return prefs.emailNotifications && prefs.bookingUpdates;
      case 'marketing':
        return prefs.emailNotifications && prefs.marketingEmails;
      default:
        return prefs.emailNotifications;
    }
  }

  // Account activation email
  async sendAccountActivatedEmail(user) {
    // Check if user wants to receive payment-related emails
    if (!this.shouldSendEmail(user, 'payment')) {
      console.log(`User ${user._id} has opted out of payment email notifications`);
      return { success: false, error: 'User opted out of email notifications' };
    }

    const subject = '🎉 Your FurSure Payment Account is Now Active!';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #007bff, #0056b3); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="margin: 0; font-size: 28px;">Payment Account Activated!</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px; opacity: 0.9;">You're ready to start earning with FurSure</p>
        </div>
        
        <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #333; margin-top: 0;">Hello ${user.name}!</h2>
          
          <p style="color: #666; line-height: 1.6; font-size: 16px;">
            Great news! Your payment account has been successfully activated and verified. 
            You can now start receiving payments from pet owners for your services.
          </p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #28a745;">
            <h3 style="color: #28a745; margin-top: 0;">What's Next?</h3>
            <ul style="color: #666; line-height: 1.8;">
              <li>Complete your service listings to attract more customers</li>
              <li>Set your availability schedule</li>
              <li>Start receiving booking requests</li>
              <li>Manage your earnings in the dashboard</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard" 
               style="background: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
              Go to Dashboard
            </a>
          </div>
          
          <p style="color: #999; font-size: 14px; margin-top: 30px;">
            If you have any questions, feel free to contact our support team.
            <br>Best regards,<br>The FurSure Team
          </p>
        </div>
      </div>
    `;

    const text = `
      Payment Account Activated!
      
      Hello ${user.name}!
      
      Great news! Your payment account has been successfully activated and verified. 
      You can now start receiving payments from pet owners for your services.
      
      What's Next?
      - Complete your service listings to attract more customers
      - Set your availability schedule
      - Start receiving booking requests
      - Manage your earnings in the dashboard
      
      Go to Dashboard: ${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard
      
      If you have any questions, feel free to contact our support team.
      Best regards,
      The FurSure Team
    `;

    return await this.sendEmail(user.email, subject, html, text);
  }

  // Information required email
  async sendInformationRequiredEmail(user) {
    // Check if user wants to receive payment-related emails
    if (!this.shouldSendEmail(user, 'payment')) {
      console.log(`User ${user._id} has opted out of payment email notifications`);
      return { success: false, error: 'User opted out of email notifications' };
    }

    const subject = '📋 Additional Information Required for Your Payment Account';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #ffc107, #e0a800); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="margin: 0; font-size: 28px;">Information Required</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px; opacity: 0.9;">Please complete your payment setup</p>
        </div>
        
        <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #333; margin-top: 0;">Hello ${user.name}!</h2>
          
          <p style="color: #666; line-height: 1.6; font-size: 16px;">
            We need some additional information to complete your payment account setup. 
            This is a standard verification process to ensure secure transactions.
          </p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ffc107;">
            <h3 style="color: #e0a800; margin-top: 0;">What You Need to Provide:</h3>
            <ul style="color: #666; line-height: 1.8;">
              <li>Government-issued ID (passport, driver's license, or national ID)</li>
              <li>Bank account details for receiving payments</li>
              <li>Business information (if applicable)</li>
              <li>Tax information for your country</li>
            </ul>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?tab=payment-setup" 
               style="background: #ffc107; color: #212529; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
              Complete Setup
            </a>
          </div>
          
          <p style="color: #999; font-size: 14px; margin-top: 30px;">
            This process usually takes just a few minutes. If you have any questions, 
            feel free to contact our support team.
            <br>Best regards,<br>The FurSure Team
          </p>
        </div>
      </div>
    `;

    const text = `
      Additional Information Required for Your Payment Account
      
      Hello ${user.name}!
      
      We need some additional information to complete your payment account setup. 
      This is a standard verification process to ensure secure transactions.
      
      What You Need to Provide:
      - Government-issued ID (passport, driver's license, or national ID)
      - Bank account details for receiving payments
      - Business information (if applicable)
      - Tax information for your country
      
      Complete Setup: ${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?tab=payment-setup
      
      This process usually takes just a few minutes. If you have any questions, 
      feel free to contact our support team.
      Best regards,
      The FurSure Team
    `;

    return await this.sendEmail(user.email, subject, html, text);
  }

  // Payment captured email
  async sendPaymentCapturedEmail(user, booking, amount) {
    // Check if user wants to receive payment-related emails
    if (!this.shouldSendEmail(user, 'payment')) {
      console.log(`User ${user._id} has opted out of payment email notifications`);
      return { success: false, error: 'User opted out of email notifications' };
    }

    const subject = '💰 Payment Captured - Service Completed!';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #28a745, #1e7e34); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="margin: 0; font-size: 28px;">Payment Captured!</h1>
          <p style="margin: 10px 0 0 0; font-size: 16px; opacity: 0.9;">€${amount.toFixed(2)} is now available for payout</p>
        </div>
        
        <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
          <h2 style="color: #333; margin-top: 0;">Hello ${user.name}!</h2>
          
          <p style="color: #666; line-height: 1.6; font-size: 16px;">
            Great news! A payment of <strong>€${amount.toFixed(2)}</strong> has been captured 
            and is now available in your account for payout.
          </p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #28a745;">
            <h3 style="color: #28a745; margin-top: 0;">Payment Details</h3>
            <p style="color: #666; margin: 5px 0;"><strong>Amount:</strong> €${amount.toFixed(2)}</p>
            <p style="color: #666; margin: 5px 0;"><strong>Service:</strong> ${booking.service || 'Pet Care Service'}</p>
            <p style="color: #666; margin: 5px 0;"><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?tab=payment-setup" 
               style="background: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
              View Earnings
            </a>
          </div>
          
          <p style="color: #999; font-size: 14px; margin-top: 30px;">
            Thank you for providing excellent service! If you have any questions about your earnings, 
            feel free to contact our support team.
            <br>Best regards,<br>The FurSure Team
          </p>
        </div>
      </div>
    `;

    const text = `
      Payment Captured - Service Completed!
      
      Hello ${user.name}!
      
      Great news! A payment of €${amount.toFixed(2)} has been captured 
      and is now available in your account for payout.
      
      Payment Details:
      - Amount: €${amount.toFixed(2)}
      - Service: ${booking.service || 'Pet Care Service'}
      - Date: ${new Date().toLocaleDateString()}
      
      View Earnings: ${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard?tab=payment-setup
      
      Thank you for providing excellent service! If you have any questions about your earnings, 
      feel free to contact our support team.
      Best regards,
      The FurSure Team
    `;

    return await this.sendEmail(user.email, subject, html, text);
  }
}

module.exports = new EmailService();

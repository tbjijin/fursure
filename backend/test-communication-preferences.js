const axios = require('axios');

// Test communication preferences API
async function testCommunicationPreferences() {
  try {
    console.log('🧪 Testing Communication Preferences API...\n');

    // Test data
    const testPreferences = {
      communicationPreferences: {
        emailNotifications: true,
        paymentUpdates: true,
        bookingUpdates: false,
        marketingEmails: false,
        smsNotifications: false
      }
    };

    // You'll need to replace these with actual values from your database
    const testUserId = '68bca24b1655614c910128f7'; // Replace with actual user ID
    const testToken = 'your_jwt_token_here'; // Replace with actual JWT token

    const API_BASE_URL = process.env.REACT_APP_API_URL ; 

    console.log('📝 Test preferences:', testPreferences);
    console.log('👤 Test user ID:', testUserId);
    console.log('🔑 Test token:', testToken ? 'Provided' : 'Missing');

    if (!testToken || testToken === 'your_jwt_token_here') {
      console.log('❌ Please provide a valid JWT token to test the API');
      console.log('   You can get a token by logging in through the frontend');
      return;
    }

    // Test updating communication preferences
    console.log('\n📤 Sending PUT request to update preferences...');
    const response = await axios.put(
      `${API_BASE_URL}/api/users/${testUserId}/communication-preferences`,
      testPreferences,
      {
        headers: { 
          Authorization: `Bearer ${testToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('✅ Response received:');
    console.log('   Status:', response.status);
    console.log('   Success:', response.data.success);
    console.log('   Message:', response.data.message);
    console.log('   Updated preferences:', response.data.data.communicationPreferences);

  } catch (error) {
    console.error('❌ Error testing communication preferences:');
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Message:', error.response.data.message);
    } else {
      console.error('   Error:', error.message);
    }
  }
}

// Test email service with preferences
async function testEmailServiceWithPreferences() {
  try {
    console.log('\n📧 Testing Email Service with Communication Preferences...\n');

    const EmailService = require('./services/emailService');

    // Mock user with communication preferences
    const mockUser = {
      _id: 'test-user-123',
      email: 'test@example.com',
      name: 'Test User',
      communicationPreferences: {
        emailNotifications: true,
        paymentUpdates: true,
        bookingUpdates: false,
        marketingEmails: false,
        smsNotifications: false
      }
    };

    // Mock user with disabled email notifications
    const mockUserDisabled = {
      _id: 'test-user-456',
      email: 'test-disabled@example.com',
      name: 'Test User Disabled',
      communicationPreferences: {
        emailNotifications: false,
        paymentUpdates: false,
        bookingUpdates: false,
        marketingEmails: false,
        smsNotifications: false
      }
    };

    console.log('📤 Testing with user who has email notifications enabled...');
    const result1 = await EmailService.sendAccountActivatedEmail(mockUser);
    console.log('   Result:', result1);

    console.log('\n📤 Testing with user who has email notifications disabled...');
    const result2 = await EmailService.sendAccountActivatedEmail(mockUserDisabled);
    console.log('   Result:', result2);

  } catch (error) {
    console.error('❌ Error testing email service:', error.message);
  }
}

// Run tests
async function runTests() {
  console.log('🚀 Starting Communication Preferences Tests\n');
  console.log('=' .repeat(50));
  
  await testCommunicationPreferences();
  await testEmailServiceWithPreferences();
  
  console.log('\n' + '=' .repeat(50));
  console.log('✅ Tests completed!');
}

// Only run if this file is executed directly
if (require.main === module) {
  runTests().catch(console.error);
}

module.exports = { testCommunicationPreferences, testEmailServiceWithPreferences };

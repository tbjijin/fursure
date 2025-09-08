const axios = require('axios');

async function testBooking() {
  try {
    // First, let's login to get a token
    const loginResponse = await axios.post('http://localhost:5050/api/auth/login', {
      email: 'kkuttyprovider@gmail.com',
      password: 'password123'
    });
    
    const token = loginResponse.data.token;
    console.log('Login successful, token:', token.substring(0, 20) + '...');
    
    // Now create a booking
    const bookingResponse = await axios.post('http://localhost:5050/api/bookings', {
      providerId: '68bd5d8e42e9f0afbffb2172',
      date: '2024-09-16T00:00:00.000Z',
      time: '10:00 AM',
      service: 'walking',
      petDetails: {
        name: 'Test Pet',
        breed: 'Golden Retriever',
        age: '2 years'
      },
      notes: 'Test booking for color coding'
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('Booking created:', bookingResponse.data);
    
    // Now check availability
    const availabilityResponse = await axios.get('http://localhost:5050/api/availability/providers/68bd5d8e42e9f0afbffb2172/availability', {
      params: {
        startDate: '2024-09-16T00:00:00.000Z',
        endDate: '2024-09-16T00:00:00.000Z'
      }
    });
    
    console.log('Availability for Sept 16:', JSON.stringify(availabilityResponse.data, null, 2));
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    console.error('Full error:', error);
  }
}

testBooking();

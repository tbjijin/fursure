const Booking = require('../models/Booking');
const User = require('../models/User');

// Check for past bookings that need review notifications
const checkPastBookings = async () => {
  try {
    const now = new Date();
    
    // Find confirmed bookings that have passed their time
    const pastBookings = await Booking.find({
      status: 'confirmed',
      date: { $lt: now }
    }).populate('owner', 'name email');

    console.log(`Found ${pastBookings.length} past bookings that need review notifications`);

    for (const booking of pastBookings) {
      // Update booking status to 'completed' automatically
      booking.status = 'completed';
      await booking.save();

      console.log(`Updated booking ${booking._id} to completed status`);
    }

    return pastBookings.length;
  } catch (error) {
    console.error('Error checking past bookings:', error);
    return 0;
  }
};

// Run the check every hour
const startNotificationScheduler = () => {
  console.log('🕐 Starting notification scheduler...');
  
  // Run immediately on startup
  checkPastBookings();
  
  // Then run every hour
  setInterval(checkPastBookings, 60 * 60 * 1000); // 1 hour
};

module.exports = {
  checkPastBookings,
  startNotificationScheduler
};


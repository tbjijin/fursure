const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Booking = require('../models/Booking');

// Get provider's availability
router.get('/', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Provider only route.'
      });
    }

    // Convert availability array back to unavailableSlots object format
    const unavailableSlots = {};
    if (user.availability && Array.isArray(user.availability)) {
      user.availability.forEach(dayAvailability => {
        if (dayAvailability.slots) {
          const dateString = dayAvailability.date.toISOString().split('T')[0];
          dayAvailability.slots.forEach(slot => {
            if (slot.unavailableTime) {
              const slotKey = `${dateString}-${slot.time}`;
              unavailableSlots[slotKey] = true;
            }
          });
        }
      });
    }

    res.json({
      success: true,
      availability: user.availability,
      workingHours: user.workingHours,
      slotDuration: user.slotDuration,
      unavailableSlots
    });
  } catch (error) {
    console.error('Error fetching availability:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching availability'
    });
  }
});

// Update provider's availability settings
router.put('/', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.role !== 'provider') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Provider only route.'
      });
    }

    const { workingHours, slotDuration, unavailableSlots } = req.body;

    // Validate working hours
    if (workingHours) {
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      for (const day of days) {
        if (workingHours[day]) {
          const { start, end, isAvailable } = workingHours[day];
          if (typeof isAvailable !== 'boolean') continue;
          
          if (isAvailable) {
            if (!start || !end || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(start) || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(end)) {
              return res.status(400).json({
                success: false,
                message: `Invalid time format for ${day}. Use HH:mm format.`
              });
            }
          }
        }
      }
      user.workingHours = workingHours;
    }

    // Validate slot duration
    if (slotDuration) {
      if (![30, 60, 90, 120].includes(slotDuration)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid slot duration. Must be 30, 60, 90, or 120 minutes.'
        });
      }
      user.slotDuration = slotDuration;
    }

    // Handle unavailable slots
    if (unavailableSlots !== undefined) {
      // Get existing availability or initialize empty array
      let availabilityArray = user.availability || [];
      if (!Array.isArray(availabilityArray)) {
        availabilityArray = [];
      }
      
      // Group unavailable slots by date
      const slotsByDate = {};
      Object.keys(unavailableSlots).forEach(slotKey => {
        const [dateString, timeSlot] = slotKey.split('-');
        if (!slotsByDate[dateString]) {
          slotsByDate[dateString] = [];
        }
        slotsByDate[dateString].push(timeSlot);
      });

      // Update or create availability entries for each date
      Object.keys(slotsByDate).forEach(dateString => {
        const date = new Date(dateString);
        const existingEntry = availabilityArray.find(entry => 
          entry.date && new Date(entry.date).toDateString() === date.toDateString()
        );
        
        if (existingEntry) {
          // Update existing entry
          const newSlots = slotsByDate[dateString].map(time => ({
            time,
            unavailableTime: true
          }));
          
          // Remove old unavailable slots for this date and add new ones
          existingEntry.slots = existingEntry.slots.filter(slot => !slot.unavailableTime);
          existingEntry.slots.push(...newSlots);
        } else {
          // Create new entry
          const slots = slotsByDate[dateString].map(time => ({
            time,
            unavailableTime: true
          }));
          
          availabilityArray.push({
            date,
            slots,
            isFullyBooked: false
          });
        }
      });

      user.availability = availabilityArray;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Availability settings updated successfully',
      workingHours: user.workingHours,
      slotDuration: user.slotDuration,
      availability: user.availability
    });
  } catch (error) {
    console.error('Error updating availability:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating availability'
    });
  }
});

// Get provider's availability for specific dates
router.get('/providers/:id/availability', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }

    const provider = await User.findById(req.params.id);
    if (!provider || provider.role !== 'provider') {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const slotDuration = provider.slotDuration || 60; // minutes
    const availability = [];

    // Generate availability for each day in the range
    const currentDate = new Date(start);
    while (currentDate <= end) {
      const dayName = currentDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      const workingHours = provider.workingHours?.[dayName];
      
      // Check if the date is in the past
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const isPastDate = currentDate < today;
      
      if (workingHours?.isAvailable && !isPastDate) {
        const slots = generateTimeSlots(currentDate, workingHours, slotDuration);
        
        // Check for existing bookings
        let existingAvailability = null;
        if (Array.isArray(provider.availability)) {
          existingAvailability = provider.availability.find(a => a.date.toDateString() === currentDate.toDateString());
        } else if (provider.availability && typeof provider.availability === 'object') {
          // If availability is an object (old format), convert it to array format
          provider.availability = [];
        }
        
        // Check for confirmed bookings in the database
        const startOfDay = new Date(currentDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(currentDate);
        endOfDay.setHours(23, 59, 59, 999);
        
        const confirmedBookings = await Booking.find({
          provider: provider._id,
          date: {
            $gte: startOfDay,
            $lte: endOfDay
          },
          status: { $in: ['confirmed', 'completed'] }
        });

        // Mark slots as booked if there are confirmed bookings
        slots.forEach(slot => {
          const confirmedBooking = confirmedBookings.find(
            booking => booking.time === slot.time
          );
          if (confirmedBooking) {
            slot.isBooked = true;
            slot.bookingId = confirmedBooking._id;
          }
        });
        
        const bookedSlots = slots.filter(slot => slot.isBooked).length;
        const totalSlots = slots.length;
        
        availability.push({
          date: new Date(currentDate),
          slots: slots,
          isFullyBooked: bookedSlots === totalSlots,
          isPartiallyBooked: bookedSlots > 0 && bookedSlots < totalSlots,
          isAvailable: bookedSlots < totalSlots
        });
      } else if (isPastDate) {
        // For past dates, mark as unavailable
        availability.push({
          date: new Date(currentDate),
          slots: [],
          isFullyBooked: false,
          isPartiallyBooked: false,
          isAvailable: false
        });
      }
      
      currentDate.setDate(currentDate.getDate() + 1);
    }

    res.json({
      success: true,
      availability,
      workingHours: provider.workingHours,
      slotDuration: provider.slotDuration
    });
  } catch (error) {
    console.error('Error fetching provider availability:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching provider availability'
    });
  }
});

// Helper function to generate time slots
function generateTimeSlots(date, workingHours, slotDuration) {
  const slots = [];
  const [startHour, startMinute] = workingHours.start.split(':').map(Number);
  const [endHour, endMinute] = workingHours.end.split(':').map(Number);
  
  let currentTime = new Date(date);
  currentTime.setHours(startHour, startMinute, 0);
  
  const endTime = new Date(date);
  endTime.setHours(endHour, endMinute, 0);

  while (currentTime < endTime) {
    const timeString = currentTime.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });

    slots.push({
      time: timeString,
      isBooked: false,
      bookingId: null
    });

    currentTime.setMinutes(currentTime.getMinutes() + slotDuration);
  }

  return slots;
}

module.exports = router;
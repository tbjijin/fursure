const express = require('express');
const Message = require('../models/Message');
const Booking = require('../models/Booking');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/messages
// @desc    Send a message
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const { receiverId, bookingId, message } = req.body;

    // Validate required fields
    if (!receiverId || !bookingId || !message) {
      return res.status(400).json({
        success: false,
        message: 'Receiver ID, booking ID, and message are required'
      });
    }

    // Verify the booking exists and user is involved
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is either owner or provider of this booking
    if (booking.owner.toString() !== req.user.id && booking.provider.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to send message for this booking'
      });
    }

    // Check if receiver is the other party in the booking
    const otherPartyId = booking.owner.toString() === req.user.id ? booking.provider.toString() : booking.owner.toString();
    if (receiverId !== otherPartyId) {
      return res.status(400).json({
        success: false,
        message: 'Invalid receiver for this booking'
      });
    }

    // Create the message
    const newMessage = new Message({
      sender: req.user.id,
      receiver: receiverId,
      booking: bookingId,
      message: message.trim()
    });

    await newMessage.save();

    // Populate sender and receiver details
    const populatedMessage = await Message.findById(newMessage._id)
      .populate('sender', '_id name profileImage')
      .populate('receiver', '_id name profileImage')
      .populate('booking', 'date timeSlot serviceDetails');

    // Emit Socket.io event for real-time messaging
    const io = req.app.get('io');
    if (io) {
      io.to(`user-${receiverId}`).emit('message-received', {
        message: populatedMessage,
        bookingId: bookingId
      });
    }

    res.json({
      success: true,
      message: 'Message sent successfully',
      data: populatedMessage
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending message'
    });
  }
});

// @route   GET /api/messages/booking/:bookingId
// @desc    Get messages for a specific booking
// @access  Private
router.get('/booking/:bookingId', auth, async (req, res) => {
  try {
    const { bookingId } = req.params;

    // Verify the booking exists and user is involved
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is either owner or provider of this booking
    if (booking.owner.toString() !== req.user.id && booking.provider.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view messages for this booking'
      });
    }

    // Get messages for this booking
    const messages = await Message.find({ booking: bookingId })
      .populate('sender', '_id name profileImage')
      .populate('receiver', '_id name profileImage')
      .sort({ createdAt: 1 });

    res.json({
      success: true,
      messages
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching messages'
    });
  }
});

// @route   GET /api/messages/conversations
// @desc    Get all conversations for the user
// @access  Private
router.get('/conversations', auth, async (req, res) => {
  try {
    // Get all bookings where user is involved
    const bookings = await Booking.find({
      $or: [
        { owner: req.user.id },
        { provider: req.user.id }
      ],
      status: { $in: ['confirmed', 'completed'] }
    }).populate('owner', '_id name profileImage').populate('provider', '_id name profileImage');

    // Get the latest message for each booking
    const conversations = await Promise.all(
      bookings.map(async (booking) => {
        const latestMessage = await Message.findOne({ booking: booking._id })
          .populate('sender', '_id name profileImage')
          .sort({ createdAt: -1 });

        const unreadCount = await Message.countDocuments({
          booking: booking._id,
          receiver: req.user.id,
          isRead: false
        });

        const otherParty = booking.owner._id.toString() === req.user.id ? booking.provider : booking.owner;

        return {
          bookingId: booking._id,
          otherParty: {
            id: otherParty._id,
            name: otherParty.name,
            profileImage: otherParty.profileImage
          },
          service: booking.serviceDetails?.type || 'Service',
          date: booking.date,
          timeSlot: booking.timeSlot,
          latestMessage: latestMessage ? {
            message: latestMessage.message,
            sender: latestMessage.sender.name,
            createdAt: latestMessage.createdAt
          } : null,
          unreadCount
        };
      })
    );

    // Sort by latest message time
    conversations.sort((a, b) => {
      if (!a.latestMessage && !b.latestMessage) return 0;
      if (!a.latestMessage) return 1;
      if (!b.latestMessage) return -1;
      return new Date(b.latestMessage.createdAt) - new Date(a.latestMessage.createdAt);
    });

    res.json({
      success: true,
      conversations
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching conversations'
    });
  }
});

// @route   PUT /api/messages/:messageId/read
// @desc    Mark a message as read
// @access  Private
router.put('/:messageId/read', auth, async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Check if user is the receiver
    if (message.receiver.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to mark this message as read'
      });
    }

    message.isRead = true;
    message.readAt = new Date();
    await message.save();

    res.json({
      success: true,
      message: 'Message marked as read'
    });
  } catch (error) {
    console.error('Mark message as read error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while marking message as read'
    });
  }
});

// @route   PUT /api/messages/booking/:bookingId/read-all
// @desc    Mark all messages in a conversation as read
// @access  Private
router.put('/booking/:bookingId/read-all', auth, async (req, res) => {
  try {
    const { bookingId } = req.params;

    // Verify the booking exists and user is involved
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is either owner or provider of this booking
    if (booking.owner.toString() !== req.user.id && booking.provider.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to mark messages as read for this booking'
      });
    }

    // Mark all unread messages as read
    await Message.updateMany(
      { 
        booking: bookingId, 
        receiver: req.user.id, 
        isRead: false 
      },
      { 
        isRead: true, 
        readAt: new Date() 
      }
    );

    res.json({
      success: true,
      message: 'All messages marked as read'
    });
  } catch (error) {
    console.error('Mark all messages as read error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while marking messages as read'
    });
  }
});

module.exports = router;

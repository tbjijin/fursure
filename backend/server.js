require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const session = require('express-session');
const passport = require('passport');
const http = require('http');
const socketIo = require('socket.io');

// Import routes
const authRoutes = require('./routes/auth');
const servicesRoutes = require('./routes/services');
const usersRoutes = require('./routes/users');
const oauthRoutes = require('./routes/oauth');
const availabilityRoutes = require('./routes/availability');
const bookingsRoutes = require('./routes/bookings');
const messagesRoutes = require('./routes/messages');

const app = express();

// Environment check
console.log('Environment Check:', {
  nodeEnv: process.env.NODE_ENV,
  port: process.env.PORT,
  googleClientIdExists: !!process.env.GOOGLE_CLIENT_ID,
  googleClientSecretExists: !!process.env.GOOGLE_CLIENT_SECRET,
  jwtSecretExists: !!process.env.JWT_SECRET,
  sessionSecretExists: !!process.env.SESSION_SECRET
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from uploads directory
app.use('/uploads', express.static('uploads'));

// Session configuration for OAuth
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-session-secret',
  resave: false,
  saveUninitialized: false
}));

// Initialize Passport
app.use(passport.initialize());
app.use(passport.session());

// Configure Passport strategies
require('./config/oauth');

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/oauth', oauthRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/messages', messagesRoutes);

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/petcare')
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.io
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join user to their personal room
  socket.on('join-user', (userId) => {
    socket.join(`user-${userId}`);
    console.log(`User ${userId} joined their room`);
  });

  // Handle new message
  socket.on('new-message', (data) => {
    // Broadcast to both sender and receiver
    socket.to(`user-${data.receiverId}`).emit('message-received', data);
    socket.emit('message-sent', data);
  });

  // Handle typing indicators
  socket.on('typing', (data) => {
    socket.to(`user-${data.receiverId}`).emit('user-typing', {
      senderId: data.senderId,
      isTyping: data.isTyping
    });
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Make io available to routes
app.set('io', io);

// Start server
const PORT = process.env.PORT || 5050;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}`);
  console.log(`🔌 Socket.io server ready`);
});
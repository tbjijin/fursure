# FurSure - Pet Care Platform

A comprehensive pet care platform connecting pet owners with service providers for various pet care services including walking, sitting, grooming, and more.

## 🚀 Features

- **User Authentication**: Secure registration and login system
- **Role-based Access**: Separate dashboards for pet owners and service providers
- **Service Management**: Providers can offer multiple services with custom pricing
- **Availability Calendar**: Color-coded calendar showing availability status
- **Real-time Booking System**: Book appointments with time slot selection
- **Real-time Messaging**: Chat system for confirmed bookings
- **Profile Management**: Upload photos, manage services, and personal information
- **Search & Filter**: Find providers by service type and location
- **Provider Profiles**: Detailed provider information with ratings and reviews
- **Privacy Protection**: Sensitive information is protected from other users

## 🛠️ Tech Stack

### Frontend
- React 18
- React Bootstrap
- React Router
- Axios
- Socket.io Client
- React Calendar

### Backend
- Node.js
- Express.js
- MongoDB with Mongoose
- Socket.io
- JWT Authentication
- Multer (file uploads)

## 📦 Installation

### Prerequisites
- Node.js (v14 or higher)
- MongoDB
- Git

### Setup

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd petcare-app
   ```

2. **Install dependencies**
   ```bash
   # Backend
   cd backend
   npm install
   
   # Frontend
   cd ../frontend
   npm install
   ```

3. **Environment Setup**
   ```bash
   # Create .env file in backend directory
   cd backend
   cp .env.example .env
   ```
   
   Add your environment variables:
   ```
   MONGODB_URI=mongodb://localhost:27017/petcare
   JWT_SECRET=your_jwt_secret
   SESSION_SECRET=your_session_secret
   GOOGLE_CLIENT_ID=your_google_client_id
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   ```

4. **Start the application**
   ```bash
   # Start backend (from backend directory)
   npm start
   
   # Start frontend (from frontend directory)
   npm start
   ```

## 🌐 Deployment

### Vercel (Recommended)
1. Push your code to GitHub
2. Connect your GitHub repository to Vercel
3. Deploy automatically

### Railway/Render
1. Connect your GitHub repository
2. Set environment variables
3. Deploy both frontend and backend

## 📱 Usage

### For Pet Owners
1. Register and create an account
2. Browse available service providers
3. Check provider availability
4. Book appointments
5. Message providers for confirmed bookings

### For Service Providers
1. Register as a provider
2. Set up your profile and services
3. Manage your availability calendar
4. Accept and manage bookings
5. Communicate with pet owners

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/profile` - Get user profile

### Services
- `GET /api/services/providers` - Get all providers
- `GET /api/services/providers/:id` - Get specific provider

### Bookings
- `POST /api/bookings` - Create new booking
- `GET /api/bookings` - Get user bookings
- `PUT /api/bookings/:id` - Update booking status

### Messages
- `POST /api/messages` - Send message
- `GET /api/messages/booking/:id` - Get messages for booking
- `GET /api/messages/conversations` - Get all conversations

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 📞 Support

For support, email support@fursure.com or create an issue in the repository.

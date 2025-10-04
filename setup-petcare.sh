#!/bin/bash

# PetCare Website Automated Setup Script for macOS
# Run this script in Terminal: bash setup-petcare.sh

echo "🐾 PetCare Website Setup Starting..."
echo "=================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check if command succeeded
check_status() {
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ $1 successful${NC}"
    else
        echo -e "${RED}❌ $1 failed${NC}"
        exit 1
    fi
}

# Check if Homebrew is installed
if ! command -v brew &> /dev/null; then
    echo -e "${YELLOW}📦 Installing Homebrew...${NC}"
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    check_status "Homebrew installation"
else
    echo -e "${GREEN}✅ Homebrew already installed${NC}"
fi

# Install Node.js if not installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}📦 Installing Node.js...${NC}"
    brew install node
    check_status "Node.js installation"
else
    echo -e "${GREEN}✅ Node.js already installed ($(node --version))${NC}"
fi

# Install MongoDB if not installed
if ! command -v mongod &> /dev/null; then
    echo -e "${YELLOW}📦 Installing MongoDB...${NC}"
    brew tap mongodb/brew
    brew install mongodb-community
    check_status "MongoDB installation"
else
    echo -e "${GREEN}✅ MongoDB already installed${NC}"
fi

# Start MongoDB service
echo -e "${YELLOW}🚀 Starting MongoDB service...${NC}"
brew services start mongodb-community
check_status "MongoDB service start"

# Create project structure
echo -e "${YELLOW}📁 Creating project structure...${NC}"
cd ~/Desktop
mkdir -p petcare-app/backend/{models,routes,middleware}
mkdir -p petcare-app/frontend
check_status "Project structure creation"

# Setup backend
echo -e "${YELLOW}⚙️ Setting up backend...${NC}"
cd petcare-app/backend

# Create package.json
cat > package.json << 'EOL'
{
  "name": "petcare-backend",
  "version": "1.0.0",
  "description": "Backend API for PetCare Connect",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  "keywords": ["petcare", "api", "express", "mongodb"],
  "author": "Your Name",
  "license": "MIT",
  "dependencies": {
    "express": "^4.18.2",
    "mongoose": "^7.5.0",
    "cors": "^2.8.5",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.0.2",
    "dotenv": "^16.3.1",
    "multer": "^1.4.5-lts.1"
  },
  "devDependencies": {
    "nodemon": "^3.0.1"
  }
}
EOL

# Install backend dependencies
echo -e "${YELLOW}📦 Installing backend dependencies...${NC}"
npm install
check_status "Backend dependencies installation"

echo -e "${GREEN}🎉 Backend setup complete!${NC}"

# Setup frontend
echo -e "${YELLOW}⚙️ Setting up frontend...${NC}"
cd ../frontend

# Create React app
npx create-react-app . --template typescript
check_status "React app creation"

# Install additional frontend dependencies
echo -e "${YELLOW}📦 Installing frontend dependencies...${NC}"
npm install bootstrap react-bootstrap axios react-router-dom react-router-bootstrap
check_status "Frontend dependencies installation"

echo -e "${GREEN}🎉 Frontend setup complete!${NC}"

const API_BASE_URL = process.env.REACT_APP_API_URL ; 

const FRONTEND_URL = process.env.REACT_APP_FRONTEND_URL ; 


# Final instructions
echo ""
echo -e "${BLUE}=================================="
echo -e "🎉 SETUP COMPLETE! 🎉"
echo -e "==================================${NC}"
echo ""
echo -e "${YELLOW}📍 Project Location:${NC} ~/Desktop/petcare-app"
echo ""
echo -e "${YELLOW}🚀 To start your website:${NC}"
echo ""
echo -e "${BLUE}Terminal 1 (Backend):${NC}"
echo "cd ~/Desktop/petcare-app/backend"
echo "npm run dev"
echo ""
echo -e "${BLUE}Terminal 2 (Frontend):${NC}"
echo "cd ~/Desktop/petcare-app/frontend"
echo "npm start"
echo ""
echo -e "${YELLOW}🌐 Your website will be available at:${NC}"
echo "Frontend: ${FRONTEND_URL}"
echo "Backend API: ${API_BASE_URL}"
echo ""
echo -e "${GREEN}Happy coding! 🐾${NC}"
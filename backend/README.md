# ===== AGRICHAIN BACKEND API =====

A comprehensive Node.js backend API for the AgriChain platform - a blockchain-powered crop traceability and farmer payment system built on Algorand.

## 🚀 Features

### Core Features
- **User Authentication & Authorization** - JWT-based auth with role-based access control
- **Crop Registration & Tracking** - Register crops on Algorand blockchain with full supply chain tracking
- **Smart Contract Integration** - PyTeal smart contracts for crop tracking, payments, and certifications
- **Escrow Payment System** - Automatic escrow and payment release using Algorand smart contracts
- **QR Code Traceability** - Generate and scan QR codes for complete crop traceability
- **Quality Assurance** - Track quality tests, certifications, and compliance data
- **Multi-Role Support** - Farmers, Buyers, Consumers, and Certifiers with different access levels

### Security Features
- Comprehensive input validation and sanitization
- Rate limiting and DDoS protection
- MongoDB injection protection
- XSS protection
- Helmet security headers
- JWT token management with refresh tokens
- Account lockout protection
- Audit logging for all critical operations

### API Endpoints
- **Authentication** - Register, login, password reset, email verification
- **Farmer APIs** - Crop management, supply chain updates, dashboard analytics
- **Buyer APIs** - Crop browsing, order management, payment processing
- **Consumer APIs** - Public traceability, QR scanning, farmer profiles
- **Admin APIs** - Platform management and monitoring

## 🛠 Technology Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **Blockchain**: Algorand (PyTeal smart contracts)
- **Authentication**: JWT with bcryptjs
- **Validation**: express-validator
- **Security**: Helmet, cors, express-rate-limit, xss-clean
- **Logging**: Winston with multiple transports
- **Environment**: dotenv configuration
- **Testing**: Jest (coming soon)

## 📋 Prerequisites

Before running the application, ensure you have:

- Node.js 18+ installed
- MongoDB running locally or MongoDB Atlas account
- Algorand TestNet account with ALGO for smart contract deployment
- Git for version control

## 🚀 Quick Start

### 1. Installation

```bash
# Clone the repository (if not already done)
cd backend

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Create necessary directories
mkdir -p logs public/uploads
```

### 2. Environment Setup

Edit the `.env` file with your configuration:

```bash
# Database
MONGO_URI=mongodb://localhost:27017/agrichain

# JWT Secret (use a strong, unique key)
JWT_SECRET=your_super_secret_jwt_key_change_in_production_minimum_32_characters

# Algorand TestNet Configuration
ALGORAND_SERVER=https://testnet-api.algonode.cloud
ALGORAND_INDEXER_SERVER=https://testnet-idx.algonode.cloud

# Your Algorand TestNet account mnemonic (25 words)
ALGORAND_MASTER_MNEMONIC=your testnet account mnemonic phrase goes here

# Other configurations...
```

### 3. Database Setup

Start MongoDB locally:
```bash
# Using MongoDB Community Server
mongod

# Or using Docker
docker run -d -p 27017:27017 --name agrichain-mongo mongo:latest
```

### 4. Smart Contract Deployment

Deploy smart contracts to Algorand TestNet:

```bash
# Navigate to smart contracts directory
cd ../smart-contracts

# Install Python dependencies (if not done)
pip install -r requirements.txt

# Deploy contracts
python deploy_contracts.py
```

Copy the returned Application IDs to your `.env` file:
```bash
CROP_TRACKING_APP_ID=123456789
PAYMENT_SYSTEM_APP_ID=123456790
CERTIFICATION_APP_ID=123456791
```

### 5. Start the Server

```bash
# Development mode
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:5000`

## 📚 API Documentation

### Base URL
```
http://localhost:5000/api/v1
```

### Authentication
Most endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <your-jwt-token>
```

### Quick API Reference

#### Authentication Endpoints
```
POST /auth/register      # Register new user
POST /auth/login         # User login
GET  /auth/me           # Get current user profile
POST /auth/refresh      # Refresh JWT token
```

#### Farmer Endpoints (Requires farmer role)
```
POST /farmer/crops                    # Register new crop
GET  /farmer/crops                    # List farmer's crops
PUT  /farmer/crops/:cropId/stage     # Update crop stage
POST /farmer/crops/:cropId/quality   # Add quality data
GET  /farmer/dashboard               # Dashboard statistics
```

#### Buyer Endpoints (Requires buyer role)
```
GET  /buyer/crops                     # Browse available crops
POST /buyer/orders                    # Create purchase order
GET  /buyer/orders                    # List buyer's orders
POST /buyer/orders/:orderId/confirm-delivery  # Confirm delivery
```

#### Consumer Endpoints (Public access)
```
GET  /consumer/crops/trace/:cropId    # Get crop traceability
GET  /consumer/qr/:qrCode            # Scan QR code
GET  /consumer/crops/search          # Search crops
GET  /consumer/stats                 # Platform statistics
```

### Full API Documentation
Visit `http://localhost:5000/api/docs` when the server is running for complete API documentation.

## 🔧 Configuration

### Environment Variables

Key configuration options:

- `NODE_ENV`: Environment (development/production)
- `PORT`: Server port (default: 5000)
- `MONGO_URI`: MongoDB connection string
- `JWT_SECRET`: JWT signing secret (minimum 32 characters)
- `ALGORAND_SERVER`: Algorand node URL
- `ALGORAND_MASTER_MNEMONIC`: Master account mnemonic for smart contracts

### Logging Configuration

Logs are written to:
- Console (development)
- `logs/agrichain.log` (all environments)
- Error logs: `logs/error.log`
- Combined logs: `logs/combined.log`

## 🧪 Testing

```bash
# Run tests (coming soon)
npm test

# Run tests with coverage
npm run test:coverage

# Run linting
npm run lint
```

## 📦 Project Structure

```
backend/
├── src/
│   ├── app.js              # Express application setup
│   ├── models/             # MongoDB schemas
│   │   ├── User.js         # User model with roles
│   │   ├── Crop.js         # Crop tracking model
│   │   └── Payment.js      # Payment/order model
│   ├── routes/             # API route handlers
│   │   ├── auth.js         # Authentication routes
│   │   ├── farmer.js       # Farmer-specific routes
│   │   ├── buyer.js        # Buyer-specific routes
│   │   └── consumer.js     # Consumer/public routes
│   ├── middleware/         # Express middleware
│   │   ├── auth.js         # Authentication middleware
│   │   └── errorHandler.js # Error handling middleware
│   ├── services/           # Business logic services
│   │   ├── algorandService.js  # Blockchain integration
│   │   └── databaseService.js  # Database operations
│   └── utils/              # Utility functions
│       └── logger.js       # Winston logging configuration
├── server.js               # Server startup script
├── package.json            # Dependencies and scripts
├── .env.example           # Environment template
└── README.md              # This file
```

## 🔐 Security Features

- **Input Validation**: express-validator for all inputs
- **SQL Injection Protection**: MongoDB sanitization
- **XSS Protection**: xss-clean middleware
- **Rate Limiting**: express-rate-limit for API protection
- **CORS**: Configurable cross-origin resource sharing
- **Helmet**: Security headers
- **JWT**: Secure token-based authentication
- **Password Hashing**: bcryptjs with salt rounds
- **Account Lockout**: Protection against brute force attacks

## 🚀 Deployment

### Development
```bash
npm run dev
```

### Production
```bash
# Build and start
npm start

# Or using PM2
pm2 start server.js --name agrichain-api
```

### Docker Deployment
```bash
# Build Docker image
docker build -t agrichain-api .

# Run container
docker run -d -p 5000:5000 --name agrichain-api agrichain-api
```

### Environment-Specific Configuration

**Production environment variables:**
- Set `NODE_ENV=production`
- Use strong JWT secrets
- Configure MongoDB Atlas connection
- Set up proper CORS origins
- Configure email service
- Set up monitoring and logging

## 📊 Monitoring & Health Checks

### Health Check Endpoints
```
GET /health         # Basic health check
GET /api/health     # Detailed service health
```

### Logging Levels
- `error`: Error conditions
- `warn`: Warning conditions  
- `info`: General information
- `http`: HTTP request logs
- `debug`: Debug information

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Troubleshooting

### Common Issues

**MongoDB Connection Failed**
- Ensure MongoDB is running
- Check connection string in `.env`
- Verify network access to MongoDB

**Algorand Connection Failed**
- Verify Algorand node URLs
- Check if TestNet is accessible
- Ensure account has sufficient ALGO balance

**JWT Token Issues**
- Verify JWT_SECRET is set and minimum 32 characters
- Check token expiration settings
- Ensure consistent secret across deployments

**Port Already in Use**
- Change PORT in `.env` file
- Kill existing process: `npx kill-port 5000`

### Getting Help

- Check the logs in `logs/agrichain.log`
- Review API documentation at `/api/docs`
- Verify environment configuration
- Check smart contract deployment status

## 🌟 Features Roadmap

- [ ] Advanced analytics and reporting
- [ ] Mobile push notifications
- [ ] Advanced search and filtering
- [ ] Batch operations for large farmers
- [ ] Integration with IoT sensors
- [ ] Multi-language support
- [ ] Advanced certification workflows
- [ ] Carbon footprint tracking
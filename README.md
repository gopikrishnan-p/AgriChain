# 🚜 AgriChain: Blockchain-Powered Crop Traceability & Farmer Payments

A revolutionary decentralized platform built on Algorand blockchain that transforms India's agricultural supply chain through transparency, instant payments, and verified organic certifications.

## 🎯 Problem Statement

India's agricultural supply chain faces critical challenges:
- **Lack of transparency** in crop origin and quality tracking
- **Delayed or unfair payments** to farmers
- **Middlemen exploitation** reducing farmer profits
- **Difficulty in verifying** organic or sustainable farming practices
- **Consumer trust issues** regarding food quality and origin

## 🛠️ Solution Overview

AgriChain leverages Algorand blockchain technology to create:
- **🔍 Complete Traceability**: Track crops from farm to market using QR codes and smart contracts
- **⚡ Instant Payments**: Automatic payments to farmers upon delivery confirmation
- **✅ Verified Certifications**: Blockchain-verified organic and sustainable farming practices
- **📱 Consumer Transparency**: Scan QR codes to view complete crop history
- **🤝 Direct Trade**: Remove middlemen and connect farmers directly with buyers

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Farmer App    │    │   Buyer App     │    │  Consumer App   │
│                 │    │                 │    │                 │
│ • Crop Register │    │ • Purchase      │    │ • QR Scanner    │
│ • QR Generate   │    │ • Payment Track │    │ • Crop History  │
│ • Payment Track │    │ • Quality Check │    │ • Verify Origin │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │   Backend API   │
                    │                 │
                    │ • User Mgmt     │
                    │ • QR Generator  │
                    │ • Blockchain    │
                    │ • Database      │
                    └─────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Algorand Chain  │    │   Smart         │    │   MongoDB       │
│                 │    │   Contracts     │    │                 │
│ • Crop Records  │    │                 │    │ • User Data     │
│ • Payments      │    │ • Crop Track    │    │ • QR Codes      │
│ • Certificates  │    │ • Auto Payment  │    │ • Metadata      │
└─────────────────┘    │ • Certification │    └─────────────────┘
                       └─────────────────┘
```

## 📁 Project Structure

```
AgriChain/
├── backend/                 # Node.js/Express API server
│   ├── src/
│   │   ├── controllers/     # API route handlers
│   │   ├── models/          # Database models
│   │   ├── services/        # Business logic
│   │   ├── middleware/      # Auth & validation
│   │   └── utils/           # Helper functions
│   ├── config/              # Configuration files
│   └── tests/               # API tests
├── frontend/
│   ├── farmer-app/          # React app for farmers
│   ├── buyer-app/           # React app for buyers
│   └── consumer-app/        # React app for consumers
├── smart-contracts/         # PyTeal smart contracts
│   ├── crop_tracking.py     # Main crop tracking contract
│   ├── payment_system.py    # Automatic payment contract
│   ├── certification.py     # Organic certification contract
│   └── deploy/              # Deployment scripts
├── docs/                    # Documentation
│   ├── api/                 # API documentation
│   ├── smart-contracts/     # Contract documentation
│   └── user-guides/         # User manuals
├── deployment/              # Docker & deployment configs
└── tests/                   # Integration tests
```

## 🚀 Quick Start

### Prerequisites

- **Node.js** (v16 or higher)
- **Python** (v3.8 or higher)
- **MongoDB** (v5.0 or higher)
- **Docker** (optional, for containerized deployment)
- **Algorand Sandbox** (for local development)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/gopikrishnan-p/AgriChain.git
   cd AgriChain
   ```

2. **Setup Algorand Sandbox**
   ```bash
   git clone https://github.com/algorand/sandbox.git
   cd sandbox
   ./sandbox up testnet
   ```

3. **Install Backend Dependencies**
   ```bash
   cd backend
   npm install
   ```

4. **Install Frontend Dependencies**
   ```bash
   # Farmer App
   cd frontend/farmer-app
   npm install
   
   # Buyer App
   cd ../buyer-app
   npm install
   
   # Consumer App
   cd ../consumer-app
   npm install
   ```

5. **Setup Environment Variables**
   ```bash
   cp backend/.env.example backend/.env
   # Edit .env with your configuration
   ```

6. **Deploy Smart Contracts**
   ```bash
   cd smart-contracts
   python deploy/deploy_contracts.py
   ```

7. **Start the Applications**
   ```bash
   # Start Backend (Terminal 1)
   cd backend
   npm run dev
   
   # Start Farmer App (Terminal 2)
   cd frontend/farmer-app
   npm start
   
   # Start Buyer App (Terminal 3)
   cd frontend/buyer-app
   npm start
   
   # Start Consumer App (Terminal 4)
   cd frontend/consumer-app
   npm start
   ```

## 🎯 Key Features

### For Farmers 🧑‍🌾
- **Crop Registration**: Register crops with farming method details
- **QR Code Generation**: Generate unique QR codes for crop batches
- **Payment Tracking**: Monitor payment status in real-time
- **Certification Management**: Upload and manage organic certificates
- **Market Price Visibility**: View current market prices

### For Buyers 🏪
- **Transparent Sourcing**: View complete crop history before purchase
- **Automatic Payments**: Set up automatic payments upon delivery
- **Quality Verification**: Verify organic certifications
- **Batch Tracking**: Track purchased batches throughout supply chain
- **Farmer Ratings**: Rate and review farmer practices

### For Consumers 👥
- **QR Code Scanning**: Scan products to view complete history
- **Farm-to-Fork Tracking**: See every step of crop journey
- **Organic Verification**: Verify authentic organic certifications
- **Farmer Stories**: Connect with the farmers who grew your food
- **Sustainability Metrics**: View environmental impact data

## 🔧 Technology Stack

### Blockchain & Smart Contracts
- **Algorand**: Main blockchain platform for fast, secure transactions
- **PyTeal**: Smart contract development language
- **Algorand SDK**: JavaScript/Python SDKs for blockchain integration

### Backend Services
- **Node.js**: Runtime environment
- **Express.js**: Web application framework
- **MongoDB**: Database for off-chain data storage
- **JWT**: Authentication and authorization
- **QRCode**: QR code generation library

### Frontend Applications
- **React.js**: User interface library
- **Material-UI**: Component library
- **Web3**: Blockchain interaction
- **React Router**: Navigation
- **Axios**: HTTP client

### Development & Deployment
- **Docker**: Containerization
- **Jest**: Testing framework
- **GitHub Actions**: CI/CD pipeline
- **ESLint**: Code linting
- **Prettier**: Code formatting

## 📊 Smart Contract Functions

### Crop Tracking Contract
```python
# Register new crop batch
register_crop(farmer_id, crop_type, quantity, farming_method, location)

# Update crop status
update_status(crop_id, status, location, timestamp)

# Transfer ownership
transfer_ownership(crop_id, new_owner, price)
```

### Payment Contract
```python
# Setup automatic payment
setup_payment(buyer_id, farmer_id, crop_id, amount, conditions)

# Release payment on delivery confirmation
confirm_delivery(crop_id, buyer_signature, farmer_signature)

# Dispute resolution
raise_dispute(payment_id, reason)
```

### Certification Contract
```python
# Issue organic certificate
issue_certificate(farmer_id, certificate_data, issuer_signature)

# Verify certificate
verify_certificate(certificate_id, crop_id)

# Revoke certificate
revoke_certificate(certificate_id, reason)
```

## 🔐 Security Features

- **Multi-signature Transactions**: Critical operations require multiple signatures
- **Role-based Access Control**: Different permissions for farmers, buyers, and consumers
- **Data Encryption**: Sensitive data encrypted at rest and in transit
- **Audit Trail**: Complete immutable record of all transactions
- **Smart Contract Verification**: All contracts audited for security vulnerabilities

## 🌍 Environmental Impact

- **Carbon Footprint Tracking**: Monitor and display environmental impact
- **Sustainable Farming Incentives**: Reward eco-friendly farming practices
- **Water Usage Monitoring**: Track and optimize water consumption
- **Soil Health Records**: Maintain long-term soil health data
- **Biodiversity Metrics**: Measure and improve farm biodiversity

## 📈 Business Benefits

### For Farmers
- **Higher Profits**: Eliminate middlemen, get fair prices
- **Faster Payments**: Instant payment upon delivery confirmation
- **Market Access**: Direct connection to buyers and consumers
- **Reputation Building**: Build trust through transparent practices

### For Buyers
- **Quality Assurance**: Verified product quality and origin
- **Supply Chain Efficiency**: Streamlined procurement processes
- **Risk Reduction**: Transparent supply chain reduces fraud
- **Consumer Trust**: Provide verified information to end consumers

### For Consumers
- **Food Safety**: Complete visibility into food origin and handling
- **Authentic Products**: Verify organic and sustainable claims
- **Informed Choices**: Make purchasing decisions based on complete information
- **Support Farmers**: Direct support to sustainable farming practices

## 📝 API Documentation

### Authentication Endpoints
```
POST /api/auth/register     # Register new user
POST /api/auth/login        # User login
POST /api/auth/refresh      # Refresh access token
POST /api/auth/logout       # User logout
```

### Farmer Endpoints
```
POST /api/farmer/crops      # Register new crop
GET  /api/farmer/crops      # Get farmer's crops
PUT  /api/farmer/crops/:id  # Update crop status
GET  /api/farmer/payments   # Get payment history
```

### Buyer Endpoints
```
GET  /api/buyer/crops       # Browse available crops
POST /api/buyer/purchase    # Purchase crop batch
GET  /api/buyer/orders      # Get purchase history
POST /api/buyer/payment     # Setup payment terms
```

### Consumer Endpoints
```
GET  /api/consumer/crop/:qr # Get crop details by QR code
GET  /api/consumer/trace/:id # Get crop traceability data
GET  /api/consumer/verify/:cert # Verify certification
```

## 🧪 Testing

### Run Unit Tests
```bash
# Backend tests
cd backend
npm test

# Smart contract tests
cd smart-contracts
python -m pytest tests/

# Frontend tests
cd frontend/farmer-app
npm test
```

### Run Integration Tests
```bash
# Full integration test suite
npm run test:integration

# Blockchain integration tests
npm run test:blockchain
```

## 🚀 Deployment

### Local Development
```bash
docker-compose up -d
```

### Production Deployment
```bash
# Build production images
docker-compose -f docker-compose.prod.yml build

# Deploy to production
docker-compose -f docker-compose.prod.yml up -d
```

## 📊 Monitoring & Analytics

- **Transaction Monitoring**: Real-time blockchain transaction tracking
- **Performance Metrics**: API response times and throughput
- **User Analytics**: User engagement and feature adoption
- **Business Intelligence**: Supply chain insights and trends
- **Alert System**: Automated alerts for critical events

## 🤝 Contributing

We welcome contributions from the community! Please read our [Contributing Guidelines](CONTRIBUTING.md) for details on our code of conduct and submission process.

### Development Setup
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **Algorand Foundation** for blockchain infrastructure
- **Indian Agricultural Community** for inspiration and requirements
- **Open Source Contributors** for valuable feedback and contributions

## 📞 Support & Contact

- **Email**: support@agrichain.com
- **Documentation**: [docs.agrichain.com](https://docs.agrichain.com)
- **Community Forum**: [community.agrichain.com](https://community.agrichain.com)
- **Issue Tracker**: [GitHub Issues](https://github.com/gopikrishnan-p/AgriChain/issues)

---

**Built with ❤️ for Indian Farmers and Sustainable Agriculture**

*"Empowering farmers through blockchain technology, one crop at a time."*
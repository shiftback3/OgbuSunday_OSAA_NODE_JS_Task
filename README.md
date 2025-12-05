# Enterprise User Registration & Authentication System

A comprehensive Node.js/TypeScript backend system demonstrating enterprise-grade user registration, authentication, and multi-factor authentication (MFA) with complete audit logging and security features.

## 🚀 Features

### Core Authentication
- **Secure User Registration** with OTP verification
- **Multi-Factor Authentication (MFA)** for enhanced security  
- **JWT-based Authentication** with session management
- **Account Lockout Protection** (5 failed attempts = 30min lockout)
- **Password Security** (bcrypt with 12 salt rounds)

### Validation & Security
- **Comprehensive Input Validation** using Joi schemas
- **Rate Limiting** to prevent brute force attacks
- **Duplicate Account Prevention** (username, email, phone)
- **Strong Password Requirements** (complexity validation)
- **Age Verification** (minimum 13 years old)

### OTP & Communication Channels
- **Multiple OTP Channels**: Email, SMS, Telegram, WhatsApp
- **Time-based Expiration** (5-10 minutes)
- **Attempt Limiting** (maximum 3 tries per OTP)
- **Secure Code Generation** (6-digit cryptographic codes)

### Audit & Monitoring
- **Complete Audit Trail** with timestamps and IP addresses
- **Security Event Logging** (login attempts, OTP events, lockouts)
- **Real-time Monitoring** capabilities
- **Comprehensive Error Tracking**

### Database & Architecture
- **TypeORM Integration** with SQLite (easily configurable for PostgreSQL/MySQL)
- **Entity Relationships** with proper foreign keys and indexes
- **Migration Support** for database schema changes
- **Production-ready Architecture**

## 📋 API Endpoints

| Endpoint | Method | Description | Rate Limit |
|----------|--------|-------------|------------|
| `/api/health` | GET | System health check | 100/15min |
| `/api/auth/register` | POST | User registration with OTP | 5/hour |
| `/api/auth/login` | POST | User authentication | 10/15min |
| `/api/auth/verify-otp` | POST | OTP verification | 3/5min |
| `/api/auth/resend-otp` | POST | Resend OTP code | 3/5min |
| `/api/auth/status/:userId` | GET | Authentication status | 100/15min |

## 🛠️ Installation & Setup

### Prerequisites
- Node.js 18+ 
- npm or yarn
- SQLite (or PostgreSQL/MySQL for production)

### Quick Start
```bash
# Clone the repository
git clone <repository-url>
cd OgbuSunday_OSAA_NODE_JS_Task

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env

# Build the project
npm run build

# Start development server
npm run dev

# The server will start on http://localhost:3333
```

### Environment Configuration
Edit `.env` file with your settings:
```env
# Server Configuration
PORT=3333
NODE_ENV=development

# Security
JWT_SECRET=your-super-secret-jwt-key
BCRYPT_SALT_ROUNDS=12

# Database (SQLite default, easily changed to PostgreSQL/MySQL)
DATABASE_URL=./database/app.sqlite

# External Services (for production)
TELEGRAM_BOT_TOKEN=your-telegram-bot-token
WHATSAPP_API_KEY=your-whatsapp-api-key
SMS_SERVICE_API_KEY=your-sms-service-key
EMAIL_SERVICE_API_KEY=your-email-service-key
```

## 🧪 Testing & Demonstration

### Health Check
```bash
curl http://localhost:3333/api/health
```

### User Registration
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe123", 
    "email": "john@example.com", 
    "phoneNumber": "+1234567890", 
    "password": "SecurePass123!", 
    "dateOfBirth": "1990-01-15", 
    "firstName": "John", 
    "lastName": "Doe", 
    "preferredOTPChannel": "email"
  }'
```

### User Login
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "johndoe123",
    "password": "SecurePass123!"
  }'
```

### OTP Verification
```bash
curl -X POST http://localhost:3333/api/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "otpId": "your-otp-id",
    "code": "123456"
  }'
```

### Comprehensive Test Suite
```bash
# Run automated tests (when available)
cd tests
npx tsx test-api.ts
```

## 📊 Database Schema

### Users Table
- **id**: UUID primary key
- **username**: Unique, 3-50 alphanumeric chars
- **email**: Unique, valid email format  
- **phoneNumber**: Unique, international format
- **hashedPassword**: bcrypt hashed password
- **dateOfBirth**: Date validation (13+ years)
- **status**: pending/active/suspended/locked
- **Security fields**: failed attempts, lockout time, verification status
- **Audit fields**: creation/update timestamps, last login info

### OTPs Table
- **id**: UUID primary key
- **code**: 6-digit verification code
- **type**: registration/login/password_reset
- **channel**: telegram/whatsapp/sms/email
- **userId**: Foreign key to users
- **expiresAt**: Time-based expiration
- **attempts**: Failed attempt counter
- **Request tracking**: IP address, user agent

### Audit Logs Table
- **id**: UUID primary key  
- **action**: Detailed action type
- **result**: success/failure/warning
- **userId**: Optional foreign key to users
- **Request context**: IP address, user agent, timestamp
- **Details**: JSON field for additional context

## 🔒 Security Features

### Password Security
- **bcrypt hashing** with 12 salt rounds
- **Complexity requirements**: uppercase, lowercase, numbers, special chars
- **Minimum length**: 8 characters
- **No plaintext storage**: Only hashed passwords stored

### Rate Limiting
- **Registration**: 5 attempts per hour per IP
- **Login**: 10 attempts per 15 minutes per IP  
- **OTP Verification**: 3 attempts per 5 minutes per OTP
- **General API**: 100 requests per 15 minutes per IP

### Account Protection
- **Automatic lockout**: After 5 failed login attempts
- **Lockout duration**: 30 minutes (configurable)
- **Real-time monitoring**: Failed attempt tracking
- **IP-based tracking**: Enhanced security monitoring

### Input Validation
- **Joi schema validation**: Comprehensive input checking
- **SQL injection prevention**: TypeORM parameterized queries
- **XSS protection**: Input sanitization and escaping
- **Type safety**: Full TypeScript implementation

## 🏗️ Architecture

### Project Structure
```
src/
├── entities/          # Database entities (User, OTP, AuditLog)
├── services/          # Business logic (UserService)
├── routes/            # API endpoints and routing
├── validators/        # Input validation schemas
├── middleware/        # Rate limiting, logging, security
├── config/            # Database and app configuration
├── types/             # TypeScript type definitions
└── utils/             # Helper utilities
```

### Technology Stack
- **Backend**: Node.js with TypeScript
- **Database**: TypeORM with SQLite (production: PostgreSQL/MySQL)
- **Validation**: Joi schema validation
- **Security**: bcrypt, JWT, express-rate-limit
- **Logging**: Winston with daily rotation
- **Build**: TypeScript compiler with ES modules

### Design Patterns
- **Repository Pattern**: Clean data access layer
- **Service Layer**: Business logic separation
- **Middleware Pattern**: Cross-cutting concerns
- **Factory Pattern**: Dynamic route creation with database injection

## 📈 Production Deployment

### Database Migration
```bash
# For PostgreSQL/MySQL production setup
npm install pg mysql2
# Update database config in src/config/database.config.ts
# Run migrations
npm run migration:run
```

### Environment Setup
```bash
# Production environment
NODE_ENV=production
DATABASE_URL=postgresql://user:pass@host:port/dbname
JWT_SECRET=your-production-secret-key
```

### Monitoring & Logging
- **Winston logging** with daily rotation
- **Audit trail** for security events
- **Error tracking** with proper error handling
- **Performance monitoring** capabilities

### Security Hardening
- **HTTPS only** in production
- **CORS configuration** for allowed origins  
- **Helmet.js** for security headers
- **Rate limiting** with Redis backing store

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

## 🙋‍♂️ Support

For questions, issues, or feature requests:
- Open an issue on GitHub
- Review the [DEMONSTRATION.md](DEMONSTRATION.md) for detailed examples
- Check the API documentation in the code comments

---

**Built with ❤️ using Node.js, TypeScript, and enterprise security best practices.**
# User Registration and Authentication System Demonstration

## Overview
This document demonstrates a complete user registration and authentication system with multi-factor authentication (MFA), comprehensive validation, audit logging, and rate limiting.

## System Features

### 🔐 Security Features
- **Password Hashing**: bcrypt with 12 salt rounds
- **Rate Limiting**: Prevents brute force attacks
- **Input Validation**: Comprehensive validation using Joi
- **Audit Logging**: Complete audit trail with timestamps and IP addresses
- **Multi-Factor Authentication**: OTP-based MFA for verified users
- **Account Lockout**: Automatic lockout after 5 failed login attempts

### 📊 Database Schema
- **Users Table**: Stores user information, security settings, and status
- **OTPs Table**: Manages OTP codes for registration and MFA
- **Audit Logs Table**: Tracks all security events and user actions

### 🛡️ Validation Rules
- **Username**: 3-50 alphanumeric characters, unique
- **Email**: Valid email format, unique
- **Phone**: International format (+1234567890), unique
- **Password**: Min 8 chars, uppercase, lowercase, number, special character
- **Age**: Must be at least 13 years old

## API Endpoints Demonstration

### 1. User Registration with OTP

**Endpoint**: `POST /api/auth/register`

**Example Request**:
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe123", 
    "email": "john@example.com", 
    "phoneNumber": "+1234567890", 
    "passcode": "SecurePass123!", 
    "dateOfBirth": "1990-01-15", 
    "firstName": "John", 
    "lastName": "Doe", 
    "preferredOTPChannel": "email"
  }'
```

**Successful Response**:
```json
{
  "success": true,
  "message": "Registration successful. OTP sent via email",
  "data": {
    "userId": "59b0404b-6e86-4b74-bfa7-7521b5a38441",
    "otpId": "1e6a5b6d-0d87-480f-b81f-72ebfdbc7227",
    "expiresIn": "10 minutes"
  }
}
```

**Features Demonstrated**:
- ✅ Unique username validation
- ✅ Email uniqueness check
- ✅ Phone number uniqueness check
- ✅ Password strength validation
- ✅ Age validation (13+ years)
- ✅ OTP generation and storage
- ✅ Secure password hashing (bcrypt)
- ✅ Audit log creation
- ✅ IP address tracking

### 2. Duplicate Registration Prevention

**Example Request** (Same username):
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe123", 
    "email": "different@example.com", 
    "phoneNumber": "+9876543210", 
    "passcode": "SecurePass123!", 
    "dateOfBirth": "1990-01-15", 
    "preferredOTPChannel": "email"
  }'
```

**Error Response**:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["Username already exists"]
}
```

### 3. Input Validation Examples

**Weak Password**:
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser2", 
    "email": "test2@example.com", 
    "phoneNumber": "+1111111111", 
    "passcode": "weak", 
    "dateOfBirth": "1990-01-15", 
    "preferredOTPChannel": "email"
  }'
```

**Response**:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "Passcode must be at least 8 characters long",
    "Passcode must contain at least one uppercase letter, one lowercase letter, one number, and one special character"
  ]
}
```

**Invalid Phone Format**:
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser3", 
    "email": "test3@example.com", 
    "phoneNumber": "123-456-7890", 
    "passcode": "ValidPass123!", 
    "dateOfBirth": "1990-01-15", 
    "preferredOTPChannel": "email"
  }'
```

**Response**:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": ["Phone number must be in international format (e.g., +1234567890)"]
}
```

### 4. OTP Verification

**Endpoint**: `POST /api/auth/verify-otp`

**Example Request** (Invalid OTP):
```bash
curl -X POST http://localhost:3333/api/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "otpId": "1e6a5b6d-0d87-480f-b81f-72ebfdbc7227",
    "code": "123456"
  }'
```

**Response**:
```json
{
  "success": false,
  "message": "Invalid OTP code"
}
```

**Features Demonstrated**:
- ✅ OTP validation
- ✅ Attempt tracking (max 3 attempts)
- ✅ Expiration checking (10 minutes)
- ✅ Audit logging of OTP attempts

### 5. User Authentication

**Endpoint**: `POST /api/auth/login`

**Example Request** (Valid Login):
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "johndoe123",
    "passcode": "SecurePass123!"
  }'
```

**Successful Response** (Unverified User - No MFA):
```json
{
  "success": true,
  "message": "Login successful",
  "requiresMFA": false,
  "data": {
    "token": "6fca31b88a13a9d353754263152dd3e336b40d7ce88f7785f2258645a6c723c5",
    "userId": "59b0404b-6e86-4b74-bfa7-7521b5a38441"
  }
}
```

**Example Request** (Invalid Credentials):
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "johndoe123",
    "passcode": "WrongPassword!"
  }'
```

**Error Response**:
```json
{
  "success": false,
  "message": "Invalid credentials"
}
```

**Features Demonstrated**:
- ✅ Multi-identifier login (username, email, or phone)
- ✅ Secure password verification
- ✅ Failed attempt tracking
- ✅ Account lockout after 5 attempts (30-minute lockout)
- ✅ MFA requirement for verified users
- ✅ Session token generation
- ✅ Comprehensive audit logging

### 6. Multi-Factor Authentication Flow

For **verified users**, the login process includes MFA:

1. **Initial Login** → Password verification
2. **MFA Trigger** → OTP sent via SMS/Email
3. **OTP Verification** → Complete authentication

**MFA Response Example**:
```json
{
  "success": true,
  "message": "MFA required. OTP sent via sms",
  "requiresMFA": true,
  "data": {
    "otpId": "uuid-here",
    "expiresIn": "5 minutes"
  }
}
```

## Audit Logging Demonstration

The system maintains comprehensive audit logs for security monitoring:

**Example Audit Log Entry**:
```sql
SELECT action, result, ipAddress, details, createdAt 
FROM audit_logs 
ORDER BY createdAt DESC;
```

**Sample Output**:
```
user_registration|success|::1|{"username":"johndoe123","email":"john@example.com","otpChannel":"email"}|2025-12-04 22:50:27
user_login_failed|failure|::1|{"reason":"Invalid passcode","failedAttempts":1}|2025-12-04 22:51:15
otp_failed|failure|::1|{"reason":"Invalid code","otpType":"registration","attempts":1}|2025-12-04 22:52:30
```

## Rate Limiting Demonstration

The system implements rate limiting to prevent abuse:

- **Registration**: 5 attempts per hour per IP
- **Login**: 10 attempts per 15 minutes per IP
- **OTP Verification**: 3 attempts per 5 minutes per OTP
- **General API**: 100 requests per 15 minutes per IP

**Rate Limit Response**:
```json
{
  "success": false,
  "message": "Too many registration attempts. Please try again later.",
  "retryAfter": "1 hour"
}
```

## Security Highlights

### 🔒 Password Security
- **Hashing**: bcrypt with 12 salt rounds
- **Complexity**: Enforced password requirements
- **Storage**: Only hashed passwords stored, never plaintext

### 🛡️ Attack Prevention
- **Brute Force**: Rate limiting and account lockout
- **SQL Injection**: TypeORM parameterized queries
- **Data Validation**: Joi schema validation
- **Input Sanitization**: Automatic escaping and validation

### 📝 Audit Trail
- **Complete Logging**: All authentication events logged
- **IP Tracking**: Source IP addresses recorded
- **Timestamp Precision**: Millisecond-level timestamps
- **Event Details**: Comprehensive context for each action

### 🔐 OTP Security
- **Expiration**: Time-based expiration (5-10 minutes)
- **Attempt Limiting**: Maximum 3 verification attempts
- **Channel Support**: Email, SMS, Telegram, WhatsApp
- **Secure Generation**: Cryptographically secure random codes

## Testing the Complete System

1. **Start the Server**:
   ```bash
   npm run dev
   ```

2. **Health Check**:
   ```bash
   curl http://localhost:3333/api/health
   ```

3. **Run Comprehensive Tests**:
   ```bash
   # Navigate to tests directory and run
   cd tests
   npx tsx test-api.ts
   ```

## Production Considerations

### Environment Variables
- Set strong JWT secrets
- Configure proper CORS origins
- Set up email/SMS service credentials
- Configure database connection strings

### Monitoring
- Set up log aggregation
- Monitor failed login attempts
- Track OTP success rates
- Alert on unusual patterns

### Scaling
- Implement Redis for rate limiting
- Use external OTP services
- Set up database replicas
- Implement proper session management

This system provides enterprise-grade security features while maintaining usability and comprehensive audit capabilities.
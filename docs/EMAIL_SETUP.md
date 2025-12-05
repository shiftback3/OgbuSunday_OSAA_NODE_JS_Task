# Email OTP Configuration

## Overview
The application now supports sending OTP codes via email using a beautiful, responsive HTML template.

## Configuration

### Environment Variables
The following environment variables have been added to `.env`:

```env
# Email Configuration (Mailtrap)
MAIL_MAILER=smtp
MAIL_HOST=smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USERNAME=a024cc7a9a5cdf
MAIL_PASSWORD=d6e02bd43908eb
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=noreply@app.com
MAIL_FROM_NAME="App Security"
```

### Mailtrap Setup
Currently configured to use **Mailtrap** for testing emails in development:
- **Service**: Mailtrap.io
- **Host**: smtp.mailtrap.io
- **Port**: 2525
- **Encryption**: TLS

**Mailtrap** captures all outgoing emails without sending them to real recipients, making it perfect for development and testing.

## Email Template

### Location
`views/email/otp.ejs`

### Features
- **Responsive Design**: Works perfectly on desktop and mobile devices
- **Modern Styling**: Beautiful gradient design with professional appearance
- **Dynamic Content**: Personalizes based on:
  - User name (first name, last name, or username)
  - OTP type (Registration, Login, Password Reset)
  - Expiry time (dynamically calculated)
  - Recipient email
- **Security Notices**: Clear warnings about not sharing the code
- **Branding**: Customizable app name and footer

### Template Variables
The template receives the following variables:
- `otpCode` - The 6-digit verification code
- `otpType` - Type of OTP (REGISTRATION, LOGIN, PASSWORD_RESET)
- `expiryMinutes` - Minutes until code expires
- `recipient` - Email address of recipient
- `userName` - User's display name (optional)
- `appName` - Application name from environment

### Email Subject Lines
Different subjects based on OTP type:
- **Registration**: "Welcome! Verify Your Account"
- **Login**: "Login Verification Code"
- **Password Reset**: "Password Reset Verification"
- **Default**: "Your Verification Code"

## How It Works

### Flow
1. User requests OTP (registration, login, or password reset)
2. System generates 6-digit code
3. OTP record saved to database with user relation
4. Email service loads EJS template
5. Template rendered with user data
6. Email sent via SMTP (Mailtrap in development)
7. User receives beautiful formatted email

### Code Changes
Updated `src/services/user.service.ts`:
- Integrated EJS template rendering
- Added Mailtrap SMTP configuration
- Enhanced personalization with user data
- Added dynamic subject lines
- Improved error handling

## Testing

### Test Registration Flow
```bash
curl -X POST http://localhost:3333/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "phoneNumber": "+1234567890",
    "password": "SecurePass123!",
    "dateOfBirth": "1990-01-15",
    "firstName": "John",
    "lastName": "Doe",
    "preferredOTPChannel": "email"
  }'
```

### Check Mailtrap Inbox
1. Log in to [Mailtrap.io](https://mailtrap.io)
2. Navigate to your inbox
3. View the beautifully formatted OTP email
4. Copy the 6-digit code
5. Use it to verify your account

## Production Setup

### For Production Use
Replace Mailtrap with a real email service:

#### Option 1: Gmail SMTP
```env
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your-email@gmail.com
MAIL_PASSWORD=your-app-password
MAIL_ENCRYPTION=tls
```

#### Option 2: SendGrid
```env
MAIL_HOST=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USERNAME=apikey
MAIL_PASSWORD=your-sendgrid-api-key
MAIL_ENCRYPTION=tls
```

#### Option 3: AWS SES
```env
MAIL_HOST=email-smtp.us-east-1.amazonaws.com
MAIL_PORT=587
MAIL_USERNAME=your-ses-smtp-username
MAIL_PASSWORD=your-ses-smtp-password
MAIL_ENCRYPTION=tls
```

#### Option 4: Postmark
```env
MAIL_HOST=smtp.postmarkapp.com
MAIL_PORT=587
MAIL_USERNAME=your-server-token
MAIL_PASSWORD=your-server-token
MAIL_ENCRYPTION=tls
```

## Customization

### Modifying the Template
Edit `views/email/otp.ejs` to customize:
- Colors and branding
- Layout and structure
- Additional content
- Footer links
- Social media links

### Example Customization
```html
<!-- Change primary color -->
<style>
  .header {
    background: linear-gradient(135deg, #YOUR_COLOR_1 0%, #YOUR_COLOR_2 100%);
  }
</style>

<!-- Add company logo -->
<div class="header">
  <img src="https://your-cdn.com/logo.png" alt="Logo" style="width: 150px; margin-bottom: 20px;">
  <h1>🔐 Verification Code</h1>
</div>
```

## Troubleshooting

### Common Issues

#### Email Not Sending
1. Check environment variables are set correctly
2. Verify SMTP credentials
3. Check application logs for errors
4. Test SMTP connection separately

#### Template Not Rendering
1. Ensure EJS package is installed: `npm install ejs`
2. Check template file exists at `views/email/otp.ejs`
3. Verify file path in `user.service.ts`

#### Emails Going to Spam
1. Configure SPF, DKIM, and DMARC records
2. Use a verified sender domain
3. Avoid spam trigger words
4. Use a reputable SMTP service

## Dependencies
- `nodemailer` - Email sending library
- `ejs` - Template rendering engine
- `@types/ejs` - TypeScript types for EJS

All dependencies are already installed.

## Support
For issues or questions about email functionality, check:
- Application logs in `logs/` directory
- Mailtrap inbox for captured emails
- SMTP connection settings in `.env`

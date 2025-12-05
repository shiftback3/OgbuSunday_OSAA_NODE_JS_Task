import { Router } from 'express';
import { DataSource } from 'typeorm';
import { AuthController } from '../controllers/auth.controller.js';
import { 
  registrationSchema, 
  loginSchema, 
  otpVerificationSchema, 
  changePasswordSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  refreshTokenSchema,
  logoutSchema,
  revokeTokenSchema,
  validate 
} from '../validators/user.validator.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { registrationLimiter, loginLimiter, otpLimiter, strictLimiter } from '../middleware/rateLimiter.js';

export function createAuthRoutes(dataSource: DataSource): Router {
  const router = Router();
  const authController = new AuthController(dataSource);
  const authMiddleware = createAuthMiddleware(dataSource);

  // Core Authentication Routes
  /**
   * @swagger
   * /auth/register:
   *   post:
   *     summary: Register a new user
   *     description: Register a new user account with OTP verification. An OTP will be sent to the provided email address.
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RegisterRequest'
   *           example:
   *             username: "johndoe123"
   *             email: "john.doe@example.com"
   *             phoneNumber: "+1234567890"
   *             password: "SecurePassword123!"
   *             dateOfBirth: "1990-01-15"
   *             firstName: "John"
   *             lastName: "Doe"
   *             referralCode: "REF123"
   *             preferredOTPChannel: "email"
   *     responses:
   *       201:
   *         description: User registered successfully, OTP sent
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         userId:
   *                           type: string
   *                           format: uuid
   *                         status:
   *                           type: string
   *                           example: "PENDING"
   *                         message:
   *                           type: string
   *                           example: "OTP sent to email"
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       409:
   *         description: User already exists
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/register', 
    registrationLimiter,
    validate(registrationSchema),
    authController.register
  );

  /**
   * @swagger
   * /auth/login:
   *   post:
   *     summary: User login
   *     description: Authenticate user with email and password. May require MFA verification for enhanced security.
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *           example:
   *             identifier: "john.doe@example.com"
   *             password: "SecurePassword123!"
   *     responses:
   *       200:
   *         description: Login successful or MFA required
   *         content:
   *           application/json:
   *             schema:
   *               oneOf:
   *                 - allOf:
   *                     - $ref: '#/components/schemas/SuccessResponse'
   *                     - type: object
   *                       properties:
   *                         data:
   *                           type: object
   *                           properties:
   *                             accessToken:
   *                               type: string
   *                               description: JWT access token
   *                             refreshToken:
   *                               type: string
   *                               description: JWT refresh token
   *                             user:
   *                               $ref: '#/components/schemas/User'
   *                             expiresIn:
   *                               type: number
   *                               description: Token expiration time in seconds
   *                 - allOf:
   *                     - $ref: '#/components/schemas/SuccessResponse'
   *                     - type: object
   *                       properties:
   *                         data:
   *                           type: object
   *                           properties:
   *                             mfaRequired:
   *                               type: boolean
   *                               example: true
   *                             userId:
   *                               type: string
   *                               format: uuid
   *                             message:
   *                               type: string
   *                               example: "MFA OTP sent to email"
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         description: Invalid credentials
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       423:
   *         description: Account locked
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/login',
    loginLimiter,
    validate(loginSchema),
    authController.login
  );

  /**
   * @swagger
   * /auth/logout:
   *   post:
   *     summary: User logout
   *     description: Logout user and invalidate current session
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Logout successful
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/SuccessResponse'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/logout',
    authController.logout
  );

  // OTP Management Routes
  /**
   * @swagger
   * /auth/verify-otp:
   *   post:
   *     summary: Verify OTP code
   *     description: Verify OTP code for user registration, MFA login, or password reset
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/VerifyOTPRequest'
   *           example:
   *             otpId: "550e8400-e29b-41d4-a716-446655440000"
   *             code: "123456"
   *     responses:
   *       200:
   *         description: OTP verified successfully
   *         content:
   *           application/json:
   *             schema:
   *               oneOf:
   *                 - allOf:
   *                     - $ref: '#/components/schemas/SuccessResponse'
   *                     - type: object
   *                       properties:
   *                         data:
   *                           type: object
   *                           properties:
   *                             accessToken:
   *                               type: string
   *                               description: JWT access token (for login MFA)
   *                             refreshToken:
   *                               type: string
   *                               description: JWT refresh token (for login MFA)
   *                             user:
   *                               $ref: '#/components/schemas/User'
   *                 - allOf:
   *                     - $ref: '#/components/schemas/SuccessResponse'
   *                     - type: object
   *                       properties:
   *                         data:
   *                           type: object
   *                           properties:
   *                             verified:
   *                               type: boolean
   *                               example: true
   *                             status:
   *                               type: string
   *                               example: "ACTIVE"
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         description: Invalid or expired OTP
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: OTP not found
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/verify-otp',
    otpLimiter,
    validate(otpVerificationSchema),
    authController.verifyOTP
  );

  /**
   * @swagger
   * /auth/resend-otp:
   *   post:
   *     summary: Resend OTP code
   *     description: Resend OTP code for registration or MFA verification
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["email", "type"]
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *               type:
   *                 type: string
   *                 enum: ["REGISTRATION", "LOGIN_MFA", "PASSWORD_RESET"]
   *           example:
   *             email: "john.doe@example.com"
   *             type: "REGISTRATION"
   *     responses:
   *       200:
   *         description: OTP resent successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         message:
   *                           type: string
   *                           example: "OTP sent successfully"
   *                         expiresAt:
   *                           type: string
   *                           format: date-time
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       404:
   *         description: User not found
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/resend-otp',
    otpLimiter,
    authController.resendOTP
  );

  // Password Management Routes
  /**
   * @swagger
   * /auth/change-password/{userId}:
   *   put:
   *     summary: Change user password
   *     description: Change the password for an authenticated user
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: User ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/ChangePasswordRequest'
   *           example:
   *             currentPassword: "OldPassword123!"
   *             newPassword: "NewSecurePassword456!"
   *     responses:
   *       200:
   *         description: Password changed successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/SuccessResponse'
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
   *       404:
   *         $ref: '#/components/responses/NotFoundError'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.put('/change-password/:userId',
    strictLimiter,
    validate(changePasswordSchema),
    authController.changePassword
  );

  /**
   * @swagger
   * /auth/request-password-reset:
   *   post:
   *     summary: Request password reset
   *     description: Request a password reset OTP to be sent to the user's email
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["email"]
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *           example:
   *             email: "john.doe@example.com"
   *     responses:
   *       200:
   *         description: Password reset OTP sent
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         message:
   *                           type: string
   *                           example: "Password reset OTP sent to email"
   *                         expiresAt:
   *                           type: string
   *                           format: date-time
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       404:
   *         description: User not found
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/request-password-reset',
    strictLimiter,
    validate(passwordResetRequestSchema),
    authController.requestPasswordReset
  );

  /**
   * @swagger
   * /auth/reset-password:
   *   post:
   *     summary: Reset password
   *     description: Reset user password using OTP verification
   *     tags: [Authentication]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["email", "otpCode", "newPassword"]
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *               otpCode:
   *                 type: string
   *                 pattern: '^[0-9]{6}$'
   *                 description: 6-digit OTP code
   *               newPassword:
   *                 type: string
   *                 minLength: 8
   *                 description: New password
   *           example:
   *             email: "john.doe@example.com"
   *             otpCode: "123456"
   *             newPassword: "NewSecurePassword456!"
   *     responses:
   *       200:
   *         description: Password reset successfully
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/SuccessResponse'
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         description: Invalid or expired OTP
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: User or OTP not found
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/reset-password',
    strictLimiter,
    validate(passwordResetSchema),
    authController.resetPassword
  );

  // JWT Token Management Routes
  /**
   * @swagger
   * /auth/refresh-token:
   *   post:
   *     summary: Refresh access token
   *     description: Get a new access token using a valid refresh token
   *     tags: [Authentication]
   *     security:
   *       - cookieAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["refreshToken"]
   *             properties:
   *               refreshToken:
   *                 type: string
   *                 description: Valid refresh token
   *           example:
   *             refreshToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
   *     responses:
   *       200:
   *         description: New access token generated
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         accessToken:
   *                           type: string
   *                           description: New JWT access token
   *                         refreshToken:
   *                           type: string
   *                           description: New JWT refresh token
   *                         expiresIn:
   *                           type: number
   *                           description: Token expiration time in seconds
   *                         user:
   *                           $ref: '#/components/schemas/User'
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         description: Invalid or expired refresh token
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/refresh-token',
    strictLimiter,
    validate(refreshTokenSchema),
    authController.refreshToken
  );

  /**
   * @swagger
   * /auth/enhanced-logout:
   *   post:
   *     summary: Enhanced logout
   *     description: Logout with comprehensive token revocation and session cleanup
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               allDevices:
   *                 type: boolean
   *                 description: Logout from all devices
   *                 default: false
   *           example:
   *             allDevices: false
   *     responses:
   *       200:
   *         description: Enhanced logout successful
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         tokensRevoked:
   *                           type: number
   *                           description: Number of tokens revoked
   *                         sessionsEnded:
   *                           type: number
   *                           description: Number of sessions ended
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/enhanced-logout',
    authMiddleware.optionalAuth,
    validate(logoutSchema),
    authController.enhancedLogout
  );

  /**
   * @swagger
   * /auth/profile:
   *   get:
   *     summary: Get user profile
   *     description: Get current authenticated user's profile information including roles and permissions
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: User profile retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/User'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       404:
   *         $ref: '#/components/responses/NotFoundError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/profile',
    authMiddleware.authenticate,
    authController.profile
  );

  /**
   * @swagger
   * /auth/sessions:
   *   get:
   *     summary: Get active sessions
   *     description: Get list of user's currently active sessions and tokens
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Active sessions retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         sessions:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               id:
   *                                 type: string
   *                                 format: uuid
   *                               deviceInfo:
   *                                 type: string
   *                               ipAddress:
   *                                 type: string
   *                               userAgent:
   *                                 type: string
   *                               createdAt:
   *                                 type: string
   *                                 format: date-time
   *                               lastActivity:
   *                                 type: string
   *                                 format: date-time
   *                               isCurrentSession:
   *                                 type: boolean
   *                         totalSessions:
   *                           type: number
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/sessions',
    authMiddleware.authenticate,
    authController.sessions
  );

  // Admin Routes
  /**
   * @swagger
   * /auth/revoke-token:
   *   post:
   *     summary: Revoke token (Admin)
   *     description: Revoke a specific user token or session (admin only operation)
   *     tags: [Authentication]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["tokenId"]
   *             properties:
   *               tokenId:
   *                 type: string
   *                 format: uuid
   *                 description: ID of the token to revoke
   *               userId:
   *                 type: string
   *                 format: uuid
   *                 description: Optional user ID for additional verification
   *               reason:
   *                 type: string
   *                 description: Reason for token revocation
   *           example:
   *             tokenId: "550e8400-e29b-41d4-a716-446655440000"
   *             reason: "Security breach - admin revocation"
   *     responses:
   *       200:
   *         description: Token revoked successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         tokenId:
   *                           type: string
   *                           format: uuid
   *                         revokedAt:
   *                           type: string
   *                           format: date-time
   *                         reason:
   *                           type: string
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
   *       404:
   *         description: Token not found
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post('/revoke-token',
    authMiddleware.authenticate,
    authMiddleware.requireRole(['admin', 'super_admin']),
    validate(revokeTokenSchema),
    authController.revokeToken
  );

  // Status and Information Routes
  /**
   * @swagger
   * /auth/status/{userId}:
   *   get:
   *     summary: Get user authentication status
   *     description: Get detailed authentication status information for a specific user
   *     tags: [Authentication]
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: User ID to check status for
   *     responses:
   *       200:
   *         description: User status retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         userId:
   *                           type: string
   *                           format: uuid
   *                         status:
   *                           type: string
   *                           enum: ["PENDING", "ACTIVE", "SUSPENDED", "LOCKED"]
   *                         isLocked:
   *                           type: boolean
   *                         loginAttempts:
   *                           type: integer
   *                         lastLogin:
   *                           type: string
   *                           format: date-time
   *                           nullable: true
   *                         mfaEnabled:
   *                           type: boolean
   *                         pendingOTPs:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               type:
   *                                 type: string
   *                                 enum: ["REGISTRATION", "LOGIN_MFA", "PASSWORD_RESET"]
   *                               expiresAt:
   *                                 type: string
   *                                 format: date-time
   *                         activeChallenges:
   *                           type: number
   *                           description: Number of active challenges
   *       400:
   *         description: Invalid user ID
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         $ref: '#/components/responses/NotFoundError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/status/:userId', 
    authController.getStatus
  );

  return router;
}
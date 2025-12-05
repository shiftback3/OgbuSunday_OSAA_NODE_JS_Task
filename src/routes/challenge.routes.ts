import { Router } from 'express';
import { DataSource } from 'typeorm';
import { ChallengeController } from '../controllers/challenge.controller.js';
import { 
  createChallengeSchema,
  verifyChallengeSchema,
  triggerLockoutSchema,
  demonstrateLockoutSchema,
  validate 
} from '../validators/user.validator.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { DefaultPermissions } from '../entities/Permission.js';
import { rateLimiter, strictLimiter, otpLimiter } from '../middleware/rateLimiter.js';

export function createChallengeRoutes(dataSource: DataSource): Router {
  const router = Router();
  const challengeController = new ChallengeController(dataSource);
  const authMiddleware = createAuthMiddleware(dataSource);

  /**
   * @swagger
   * /challenges/create:
   *   post:
   *     summary: Create challenge (Admin)
   *     description: Create a new security challenge for a specific user (admin only operation)
   *     tags: [Challenges]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateChallengeRequest'
   *           example:
   *             userId: "550e8400-e29b-41d4-a716-446655440000"
   *             question: "What is the name of your first pet?"
   *             expectedAnswer: "Fluffy"
   *     responses:
   *       201:
   *         description: Challenge created successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       $ref: '#/components/schemas/Challenge'
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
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
  router.post('/create',
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.USER_ADMIN]),
    rateLimiter,
    validate(createChallengeSchema),
    challengeController.createChallenge
  );

  /**
   * @swagger
   * /challenges/verify:
   *   post:
   *     summary: Verify challenge response
   *     description: Verify the answer to a security challenge (typically used for account unlock)
   *     tags: [Challenges]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/VerifyChallengeRequest'
   *           example:
   *             challengeId: "550e8400-e29b-41d4-a716-446655440000"
   *             answer: "Fluffy"
   *     responses:
   *       200:
   *         description: Challenge verified successfully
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
   *                         challengeId:
   *                           type: string
   *                           format: uuid
   *                         verified:
   *                           type: boolean
   *                           example: true
   *                         userUnlocked:
   *                           type: boolean
   *                           description: Whether the user account was unlocked
   *                         message:
   *                           type: string
   *                           example: "Challenge verified successfully"
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         description: Invalid challenge answer
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/ErrorResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         attemptsRemaining:
   *                           type: number
   *                           description: Number of attempts remaining
   *                         challengeStatus:
   *                           type: string
   *                           enum: ["ACTIVE", "FAILED", "EXPIRED"]
   *       404:
   *         description: Challenge not found or expired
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
  router.post('/verify',
    otpLimiter, // Use OTP limiter for challenge verification
    validate(verifyChallengeSchema),
    challengeController.verifyChallenge
  );

  /**
   * @swagger
   * /challenges/trigger-lockout:
   *   post:
   *     summary: Trigger account lockout (Admin)
   *     description: Manually trigger an account lockout and create an unlock challenge (admin only operation)
   *     tags: [Challenges]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["userId", "reason"]
   *             properties:
   *               userId:
   *                 type: string
   *                 format: uuid
   *                 description: ID of the user to lock
   *               reason:
   *                 type: string
   *                 minLength: 10
   *                 maxLength: 200
   *                 description: Reason for the lockout
   *               createChallenge:
   *                 type: boolean
   *                 default: true
   *                 description: Whether to create an unlock challenge
   *           example:
   *             userId: "550e8400-e29b-41d4-a716-446655440000"
   *             reason: "Multiple failed login attempts detected"
   *             createChallenge: true
   *     responses:
   *       200:
   *         description: Account locked and challenge created successfully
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
   *                         locked:
   *                           type: boolean
   *                           example: true
   *                         challenge:
   *                           $ref: '#/components/schemas/Challenge'
   *                         lockoutReason:
   *                           type: string
   *                         lockedAt:
   *                           type: string
   *                           format: date-time
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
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
  router.post('/trigger-lockout',
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.USER_ADMIN]),
    strictLimiter,
    validate(triggerLockoutSchema),
    challengeController.triggerLockout
  );

  /**
   * @swagger
   * /challenges/demonstrate-lockout:
   *   post:
   *     summary: Demonstrate lockout scenario
   *     description: Demonstrate the account lockout mechanism by simulating multiple failed login attempts (for demonstration purposes)
   *     tags: [Challenges]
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
   *                 description: Email of the user to demonstrate lockout for
   *               attempts:
   *                 type: number
   *                 minimum: 1
   *                 maximum: 10
   *                 default: 5
   *                 description: Number of failed attempts to simulate
   *           example:
   *             email: "demo@example.com"
   *             attempts: 5
   *     responses:
   *       200:
   *         description: Lockout demonstration completed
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
   *                         email:
   *                           type: string
   *                           format: email
   *                         failedAttempts:
   *                           type: number
   *                           description: Number of failed attempts simulated
   *                         accountLocked:
   *                           type: boolean
   *                           description: Whether the account was locked
   *                         challenge:
   *                           $ref: '#/components/schemas/Challenge'
   *                           description: Created unlock challenge (if account was locked)
   *                         message:
   *                           type: string
   *                           example: "Lockout demonstration completed"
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
  router.post('/demonstrate-lockout',
    rateLimiter,
    validate(demonstrateLockoutSchema),
    challengeController.demonstrateLockout
  );

  /**
   * @swagger
   * /challenges/user/{userId}:
   *   get:
   *     summary: Get user challenges
   *     description: Get all active challenges for a specific user (user can access own challenges, admins can access any user's challenges)
   *     tags: [Challenges]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: User ID to get challenges for
   *       - in: query
   *         name: status
   *         schema:
   *           type: string
   *           enum: ["ACTIVE", "COMPLETED", "EXPIRED", "FAILED"]
   *         description: Filter challenges by status
   *       - in: query
   *         name: type
   *         schema:
   *           type: string
   *           enum: ["ACCOUNT_UNLOCK", "SECURITY_VERIFICATION"]
   *         description: Filter challenges by type
   *     responses:
   *       200:
   *         description: User challenges retrieved successfully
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
   *                         challenges:
   *                           type: array
   *                           items:
   *                             $ref: '#/components/schemas/Challenge'
   *                         totalChallenges:
   *                           type: number
   *                         activeChallenges:
   *                           type: number
   *                         completedChallenges:
   *                           type: number
   *       400:
   *         description: Invalid user ID or query parameters
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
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
  router.get('/user/:userId',
    authMiddleware.authenticate,
    rateLimiter,
    challengeController.getUserChallenges
  );

  /**
   * @swagger
   * /challenges/stats:
   *   get:
   *     summary: Get challenge statistics (Admin)
   *     description: Get comprehensive statistics about challenges in the system (admin only)
   *     tags: [Challenges]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: startDate
   *         schema:
   *           type: string
   *           format: date
   *         description: Start date for statistics (YYYY-MM-DD)
   *       - in: query
   *         name: endDate
   *         schema:
   *           type: string
   *           format: date
   *         description: End date for statistics (YYYY-MM-DD)
   *       - in: query
   *         name: type
   *         schema:
   *           type: string
   *           enum: ["ACCOUNT_UNLOCK", "SECURITY_VERIFICATION"]
   *         description: Filter statistics by challenge type
   *     responses:
   *       200:
   *         description: Challenge statistics retrieved successfully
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
   *                         totalChallenges:
   *                           type: number
   *                           description: Total number of challenges created
   *                         activeChallenges:
   *                           type: number
   *                           description: Number of currently active challenges
   *                         completedChallenges:
   *                           type: number
   *                           description: Number of successfully completed challenges
   *                         failedChallenges:
   *                           type: number
   *                           description: Number of failed challenges
   *                         expiredChallenges:
   *                           type: number
   *                           description: Number of expired challenges
   *                         challengesByType:
   *                           type: object
   *                           properties:
   *                             ACCOUNT_UNLOCK:
   *                               type: number
   *                             SECURITY_VERIFICATION:
   *                               type: number
   *                         successRate:
   *                           type: number
   *                           minimum: 0
   *                           maximum: 100
   *                           description: Challenge success rate as a percentage
   *                         averageAttempts:
   *                           type: number
   *                           description: Average number of attempts per challenge
   *                         usersWithActiveChallenges:
   *                           type: number
   *                           description: Number of users with active challenges
   *                         recentChallenges:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               id:
   *                                 type: string
   *                                 format: uuid
   *                               type:
   *                                 type: string
   *                               status:
   *                                 type: string
   *                               createdAt:
   *                                 type: string
   *                                 format: date-time
   *                               completedAt:
   *                                 type: string
   *                                 format: date-time
   *                                 nullable: true
   *                         dateRange:
   *                           type: object
   *                           properties:
   *                             startDate:
   *                               type: string
   *                               format: date
   *                             endDate:
   *                               type: string
   *                               format: date
   *       400:
   *         description: Invalid query parameters
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
   *       429:
   *         $ref: '#/components/responses/RateLimitError'
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/stats',
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.AUDIT_READ, DefaultPermissions.USER_ADMIN]),
    rateLimiter,
    challengeController.getChallengeStats
  );

  return router;
}
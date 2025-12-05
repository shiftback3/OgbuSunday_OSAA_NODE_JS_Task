import { Router } from 'express';
import { DataSource } from 'typeorm';
import Joi from 'joi';
import { BaseController } from '../controllers/base.controller.js';
import { UserService } from '../services/user.service.js';
import { rateLimiter } from '../middleware/rateLimiter.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { DefaultPermissions } from '../entities/Permission.js';

// Validation schemas
const getUsersSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid('PENDING', 'ACTIVE', 'SUSPENDED', 'LOCKED').optional(),
  search: Joi.string().min(3).max(50).optional()
});

const updateUserStatusSchema = Joi.object({
  status: Joi.string().valid('ACTIVE', 'SUSPENDED', 'LOCKED').required(),
  reason: Joi.string().min(10).max(500).required()
});

export class UserController extends BaseController {
  private userService: UserService;

  constructor(dataSource: DataSource) {
    super(dataSource);
    this.userService = new UserService(dataSource);
  }

  /**
   * Get users with pagination and filtering
   */
  getUsers = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const { error, value } = getUsersSchema.validate(req.query);
    if (error) {
      return this.errorResponse(res, 'Invalid query parameters', 400, error.details.map(d => d.message));
    }

    const { page, limit, status, search } = value;

    // In a real implementation, you'd add proper pagination and filtering
    const users = await this.userService.findUsers({
      page,
      limit,
      status,
      search
    });

    this.logAction('USERS_RETRIEVED', req.user?.id, {
      ...this.getClientInfo(req),
      filters: { status, search, page, limit }
    });

    this.successResponse(res, users, 'Users retrieved successfully');
  });

  /**
   * Get user details by ID
   */
  getUserById = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const { userId } = req.params;

    if (!userId) {
      return this.errorResponse(res, 'User ID is required', 400);
    }

    const user = await this.userService.findUserById(userId);
    if (!user) {
      return this.errorResponse(res, 'User not found', 404);
    }

    // Remove sensitive data - note: User entity doesn't have password field directly
    const userDetails = {
      id: user.id,
      username: user.username,
      email: user.email,
      phoneNumber: user.phoneNumber,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      failedLoginAttempts: user.failedLoginAttempts,
      lastLoginAt: user.lastLoginAt,
      lastLoginIp: user.lastLoginIp,
      roles: user.roles,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      isLocked: user.isLocked()
    };

    this.logAction('USER_DETAILS_VIEWED', req.user?.id, {
      ...this.getClientInfo(req),
      targetUserId: userId
    });

    this.successResponse(res, userDetails, 'User details retrieved');
  });

  /**
   * Update user status (admin operation)
   */
  updateUserStatus = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const { userId } = req.params;
    const { error, value } = updateUserStatusSchema.validate(req.body);

    if (error) {
      return this.errorResponse(res, 'Validation failed', 400, error.details.map(d => d.message));
    }

    if (!userId) {
      return this.errorResponse(res, 'User ID is required', 400);
    }

    const { status, reason } = value;

    const result = await this.userService.updateUserStatus(userId, status, reason, req.user?.id);

    this.logAction('USER_STATUS_UPDATED', req.user?.id, {
      ...this.getClientInfo(req),
      targetUserId: userId,
      newStatus: status,
      reason
    });

    this.successResponse(res, result, 'User status updated successfully');
  });

  /**
   * Get user statistics
   */
  getUserStats = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const stats = await this.userService.getUserStatistics();

    this.logAction('USER_STATS_RETRIEVED', req.user?.id, {
      ...this.getClientInfo(req)
    });

    this.successResponse(res, stats, 'User statistics retrieved');
  });

  /**
   * Search users by username or email
   */
  searchUsers = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const { query } = req.query;

    if (!query || query.length < 3) {
      return this.errorResponse(res, 'Search query must be at least 3 characters', 400);
    }

    const users = await this.userService.searchUsers(query as string);

    this.logAction('USERS_SEARCHED', req.user?.id, {
      ...this.getClientInfo(req),
      searchQuery: query
    });

    this.successResponse(res, users, 'Search completed');
  });
}

export function createUserRoutes(dataSource: DataSource): Router {
  const router = Router();
  const userController = new UserController(dataSource);
  const authMiddleware = createAuthMiddleware(dataSource);

  /**
   * @swagger
   * /users:
   *   get:
   *     summary: Get users (Admin)
   *     description: Get a paginated list of users with optional filtering (admin only)
   *     tags: [Users]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           minimum: 1
   *           default: 1
   *         description: Page number for pagination
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 100
   *           default: 10
   *         description: Number of users per page
   *       - in: query
   *         name: status
   *         schema:
   *           type: string
   *           enum: ["PENDING", "ACTIVE", "SUSPENDED", "LOCKED"]
   *         description: Filter users by status
   *       - in: query
   *         name: search
   *         schema:
   *           type: string
   *           minLength: 3
   *           maxLength: 50
   *         description: Search users by username or email
   *     responses:
   *       200:
   *         description: Users retrieved successfully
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
   *                         users:
   *                           type: array
   *                           items:
   *                             $ref: '#/components/schemas/User'
   *                         pagination:
   *                           type: object
   *                           properties:
   *                             page:
   *                               type: number
   *                             limit:
   *                               type: number
   *                             totalUsers:
   *                               type: number
   *                             totalPages:
   *                               type: number
   *                             hasNext:
   *                               type: boolean
   *                             hasPrevious:
   *                               type: boolean
   *                         filters:
   *                           type: object
   *                           properties:
   *                             status:
   *                               type: string
   *                               nullable: true
   *                             search:
   *                               type: string
   *                               nullable: true
   *       400:
   *         $ref: '#/components/responses/ValidationError'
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
  router.get('/', 
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.USER_READ, DefaultPermissions.USER_ADMIN]),
    rateLimiter, 
    userController.getUsers
  );

  /**
   * @swagger
   * /users/stats:
   *   get:
   *     summary: Get user statistics (Admin)
   *     description: Get comprehensive user statistics and metrics (admin only)
   *     tags: [Users]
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
   *     responses:
   *       200:
   *         description: User statistics retrieved successfully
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
   *                         totalUsers:
   *                           type: number
   *                           description: Total number of registered users
   *                         usersByStatus:
   *                           type: object
   *                           properties:
   *                             PENDING:
   *                               type: number
   *                             ACTIVE:
   *                               type: number
   *                             SUSPENDED:
   *                               type: number
   *                             LOCKED:
   *                               type: number
   *                         newUsersToday:
   *                           type: number
   *                           description: Number of users registered today
   *                         newUsersThisWeek:
   *                           type: number
   *                           description: Number of users registered this week
   *                         newUsersThisMonth:
   *                           type: number
   *                           description: Number of users registered this month
   *                         activeUsersToday:
   *                           type: number
   *                           description: Number of users who logged in today
   *                         lockedUsers:
   *                           type: number
   *                           description: Number of currently locked users
   *                         usersWithMFA:
   *                           type: number
   *                           description: Number of users with MFA enabled
   *                         averageLoginAttempts:
   *                           type: number
   *                           description: Average login attempts per user
   *                         registrationTrend:
   *                           type: array
   *                           items:
   *                             type: object
   *                             properties:
   *                               date:
   *                                 type: string
   *                                 format: date
   *                               count:
   *                                 type: number
   *                         lastUpdated:
   *                           type: string
   *                           format: date-time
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
    authMiddleware.requirePermission([DefaultPermissions.USER_ADMIN, DefaultPermissions.AUDIT_READ]),
    rateLimiter, 
    userController.getUserStats
  );

  /**
   * @swagger
   * /users/search:
   *   get:
   *     summary: Search users (Admin/Moderator)
   *     description: Search for users by username or email (requires user read permissions)
   *     tags: [Users]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: query
   *         required: true
   *         schema:
   *           type: string
   *           minLength: 3
   *           maxLength: 50
   *         description: Search query (minimum 3 characters)
   *         example: "john"
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 50
   *           default: 10
   *         description: Maximum number of results to return
   *     responses:
   *       200:
   *         description: Search results retrieved successfully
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
   *                         users:
   *                           type: array
   *                           items:
   *                             allOf:
   *                               - $ref: '#/components/schemas/User'
   *                               - type: object
   *                                 properties:
   *                                   relevanceScore:
   *                                     type: number
   *                                     description: Search relevance score
   *                         query:
   *                           type: string
   *                           description: The search query used
   *                         totalResults:
   *                           type: number
   *                           description: Total number of matching users
   *                         searchTime:
   *                           type: number
   *                           description: Search execution time in milliseconds
   *       400:
   *         description: Invalid search query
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
  router.get('/search', 
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.USER_READ]),
    rateLimiter, 
    userController.searchUsers
  );

  /**
   * @swagger
   * /users/{userId}:
   *   get:
   *     summary: Get user details
   *     description: Get detailed information about a specific user (users can access their own data, admins can access any user's data)
   *     tags: [Users]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: User ID to retrieve details for
   *       - in: query
   *         name: includeRoles
   *         schema:
   *           type: boolean
   *           default: true
   *         description: Include user roles and permissions in response
   *       - in: query
   *         name: includeAuditLog
   *         schema:
   *           type: boolean
   *           default: false
   *         description: Include recent audit log entries (admin only)
   *     responses:
   *       200:
   *         description: User details retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       allOf:
   *                         - $ref: '#/components/schemas/User'
   *                         - type: object
   *                           properties:
   *                             auditLog:
   *                               type: array
   *                               items:
   *                                 type: object
   *                                 properties:
   *                                   action:
   *                                     type: string
   *                                   timestamp:
   *                                     type: string
   *                                     format: date-time
   *                                   ipAddress:
   *                                     type: string
   *                                   userAgent:
   *                                     type: string
   *                             securityInfo:
   *                               type: object
   *                               properties:
   *                                 mfaEnabled:
   *                                   type: boolean
   *                                 lastPasswordChange:
   *                                   type: string
   *                                   format: date-time
   *                                   nullable: true
   *                                 activeSessions:
   *                                   type: number
   *                                 pendingChallenges:
   *                                   type: number
   *       400:
   *         description: Invalid user ID
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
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
  router.get('/:userId', 
    authMiddleware.authenticate,
    authMiddleware.requireOwnership('userId'),
    rateLimiter, 
    userController.getUserById
  );

  /**
   * @swagger
   * /users/{userId}/status:
   *   put:
   *     summary: Update user status (Admin)
   *     description: Update the status of a user account (admin only operation)
   *     tags: [Users]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema:
   *           type: string
   *           format: uuid
   *         description: User ID to update status for
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: ["status", "reason"]
   *             properties:
   *               status:
   *                 type: string
   *                 enum: ["ACTIVE", "SUSPENDED", "LOCKED"]
   *                 description: New status for the user
   *               reason:
   *                 type: string
   *                 minLength: 10
   *                 maxLength: 500
   *                 description: Reason for the status change
   *               notifyUser:
   *                 type: boolean
   *                 default: true
   *                 description: Whether to notify the user about the status change
   *           example:
   *             status: "SUSPENDED"
   *             reason: "Violation of terms of service - repeated policy infractions"
   *             notifyUser: true
   *     responses:
   *       200:
   *         description: User status updated successfully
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
   *                         previousStatus:
   *                           type: string
   *                           enum: ["PENDING", "ACTIVE", "SUSPENDED", "LOCKED"]
   *                         newStatus:
   *                           type: string
   *                           enum: ["ACTIVE", "SUSPENDED", "LOCKED"]
   *                         reason:
   *                           type: string
   *                         updatedBy:
   *                           type: string
   *                           format: uuid
   *                           description: Admin user ID who made the change
   *                         updatedAt:
   *                           type: string
   *                           format: date-time
   *                         notificationSent:
   *                           type: boolean
   *                           description: Whether notification was sent to user
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       401:
   *         $ref: '#/components/responses/UnauthorizedError'
   *       403:
   *         $ref: '#/components/responses/ForbiddenError'
   *       404:
   *         $ref: '#/components/responses/NotFoundError'
   *       409:
   *         description: Invalid status transition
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
  router.put('/:userId/status', 
    authMiddleware.authenticate,
    authMiddleware.requirePermission([DefaultPermissions.USER_ADMIN]),
    rateLimiter, 
    userController.updateUserStatus
  );

  return router;
}
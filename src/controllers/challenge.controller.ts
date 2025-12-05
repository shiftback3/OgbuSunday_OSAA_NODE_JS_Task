import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { ChallengeService } from '../services/challenge.service.js';
import type { ChallengeCreationData, ChallengeVerificationData } from '../services/challenge.service.js';
import { BaseController } from './base.controller.js';
import { ChallengeType, ChallengeDifficulty } from '../entities/Challenge.js';

interface AuthenticatedRequest extends Request {
  validatedBody?: any;
  user?: {
    userId: string;
    username: string;
    roles: string[];
    permissions: string[];
  };
}

export class ChallengeController extends BaseController {
  private challengeService: ChallengeService;

  constructor(dataSource: DataSource) {
    super(dataSource);
    this.challengeService = new ChallengeService(dataSource);
  }

  /**
   * Create a new challenge for a user
   */
  createChallenge = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { userId, type, difficulty, expiryMinutes, maxAttempts } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    // Validate challenge type
    if (!Object.values(ChallengeType).includes(type)) {
      return this.errorResponse(res, 'Invalid challenge type', 400);
    }

    const challengeData: ChallengeCreationData = {
      userId,
      type,
      difficulty: difficulty || ChallengeDifficulty.MEDIUM,
      expiryMinutes: expiryMinutes || 30,
      maxAttempts: maxAttempts || 3,
      ipAddress,
      userAgent
    };

    const result = await this.challengeService.createChallenge(challengeData);

    this.logAction('OTP_GENERATED', req.user?.userId, {
      targetUserId: userId,
      challengeType: type,
      ...this.getClientInfo(req)
    });

    if (result.success) {
      this.successResponse(res, {
        challengeId: result.challengeId,
        challengeCode: result.challengeCode,
        question: result.question,
        difficulty: result.difficulty,
        attemptsRemaining: result.attemptsRemaining,
        expiresAt: result.expiresAt
      }, result.message);
    } else {
      this.errorResponse(res, result.message, 400);
    }
  });

  /**
   * Verify challenge response
   */
  verifyChallenge = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { challengeCode, answer } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    if (!challengeCode || !answer) {
      return this.errorResponse(res, 'Challenge code and answer are required', 400);
    }

    const verificationData: ChallengeVerificationData = {
      challengeCode,
      answer,
      ipAddress,
      userAgent
    };

    const result = await this.challengeService.verifyChallenge(verificationData);

    this.logAction('OTP_VALIDATED', undefined, {
      challengeCode,
      success: result.success,
      userUnlocked: result.userUnlocked,
      ...this.getClientInfo(req)
    });

    if (result.success) {
      this.successResponse(res, {
        challengeId: result.challengeId,
        userUnlocked: result.userUnlocked,
        completedAt: new Date().toISOString()
      }, result.message);
    } else {
      const statusCode = result.attemptsRemaining === 0 ? 423 : 400;
      res.status(statusCode).json({
        success: false,
        message: result.message,
        challengeId: result.challengeId,
        attemptsRemaining: result.attemptsRemaining,
        timestamp: new Date().toISOString()
      });
    }
  });

  /**
   * Trigger account lockout and create unlock challenge
   */
  triggerLockout = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { userId, reason } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    if (!userId) {
      return this.errorResponse(res, 'User ID is required', 400);
    }

    const result = await this.challengeService.triggerAccountLockout(
      userId,
      reason || 'Manual lockout trigger',
      ipAddress,
      userAgent
    );

    this.logAction('ACCOUNT_LOCKED', req.user?.userId, {
      targetUserId: userId,
      reason: reason || 'Manual lockout trigger',
      adminTriggered: true,
      ...this.getClientInfo(req)
    });

    if (result.success) {
      this.successResponse(res, {
        challengeId: result.challengeId,
        challengeCode: result.challengeCode,
        question: result.question,
        difficulty: result.difficulty,
        attemptsRemaining: result.attemptsRemaining,
        expiresAt: result.expiresAt,
        lockoutTriggered: true
      }, result.message);
    } else {
      this.errorResponse(res, result.message, 400);
    }
  });

  /**
   * Get user's active challenges
   */
  getUserChallenges = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { userId } = req.params;
    
    if (!userId) {
      return this.errorResponse(res, 'User ID is required', 400);
    }

    // Check if user can access this resource
    const isOwnResource = req.user?.userId === userId;
    const isAdmin = req.user?.roles?.includes('admin') || req.user?.roles?.includes('super_admin');

    if (!isOwnResource && !isAdmin) {
      return this.errorResponse(res, 'Insufficient permissions', 403);
    }

    const challenges = await this.challengeService.getUserActiveChallenges(userId);

    // Filter sensitive information for non-admin users
    const filteredChallenges = challenges.map(challenge => ({
      id: challenge.id,
      challengeCode: challenge.challengeCode,
      type: challenge.type,
      difficulty: challenge.difficulty,
      question: challenge.question,
      attemptCount: challenge.attemptCount,
      maxAttempts: challenge.maxAttempts,
      expiresAt: challenge.expiresAt,
      createdAt: challenge.createdAt,
      status: challenge.status
    }));

    this.logAction('USER_DETAILS_VIEWED', req.user?.userId, {
      targetUserId: userId,
      resourceType: 'challenges',
      challengeCount: filteredChallenges.length,
      ...this.getClientInfo(req)
    });

    this.successResponse(res, {
      challenges: filteredChallenges,
      count: filteredChallenges.length
    }, 'User challenges retrieved successfully');
  });

  /**
   * Demonstrate multiple failed login attempts leading to lockout
   */
  demonstrateLockout = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { username, attempts } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    if (!username) {
      return this.errorResponse(res, 'Username is required', 400);
    }

    const attemptCount = attempts || 5; // Default to 5 failed attempts
    const results = [];

    // Simulate multiple failed login attempts
    for (let i = 1; i <= attemptCount; i++) {
      const attemptResult = {
        attempt: i,
        timestamp: new Date().toISOString(),
        success: false,
        message: `Login attempt ${i} failed - invalid credentials`
      };

      results.push(attemptResult);

      // Log each failed attempt
      this.logAction('USER_LOGIN_FAILED', undefined, {
        username,
        attemptNumber: i,
        ipAddress,
        simulatedTest: true
      });

      // Small delay to make it more realistic
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // After multiple failures, trigger account lockout
    // Note: In a real scenario, this would be based on actual user lookup
    const lockoutResult = {
      lockoutTriggered: true,
      timestamp: new Date().toISOString(),
      message: `Account locked after ${attemptCount} failed attempts`,
      nextStep: 'Complete challenge-response verification to unlock'
    };

    results.push(lockoutResult);

    this.logAction('ACCOUNT_LOCKED', undefined, {
      username,
      totalFailedAttempts: attemptCount,
      lockoutReason: 'Multiple failed login attempts (demonstration)',
      ipAddress,
      simulatedTest: true
    });

    this.successResponse(res, {
      demonstration: true,
      username,
      totalAttempts: attemptCount,
      results,
      summary: {
        accountLocked: true,
        lockoutReason: 'Multiple failed login attempts',
        unlockMethod: 'Challenge-response verification',
        challengeRequired: true
      }
    }, `Lockout demonstration completed for ${attemptCount} failed attempts`);
  });

  /**
   * Get challenge statistics (admin only)
   */
  getChallengeStats = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // This would require additional database queries to get statistics
    // For now, returning a placeholder response
    
    const stats = {
      totalChallenges: 0,
      activeChallenges: 0,
      completedChallenges: 0,
      failedChallenges: 0,
      expiredChallenges: 0,
      byType: {
        account_unlock: 0,
        security_verification: 0,
        password_reset: 0,
        suspicious_activity: 0,
        multi_device_login: 0
      },
      byDifficulty: {
        easy: 0,
        medium: 0,
        hard: 0,
        captcha: 0
      }
    };

    this.logAction('USER_STATS_RETRIEVED', req.user?.userId, {
      resourceType: 'challenges',
      ...this.getClientInfo(req)
    });

    this.successResponse(res, stats, 'Challenge statistics retrieved');
  });
}
import { Repository, DataSource } from 'typeorm';
import { Challenge, ChallengeType, ChallengeStatus, ChallengeDifficulty } from '../entities/Challenge.js';
import { User, UserStatus } from '../entities/User.js';
import { AuditLog, AuditAction, AuditResult } from '../entities/AuditLog.js';
import crypto from 'crypto';

export interface ChallengeQuestion {
  question: string;
  answer: string;
  difficulty: ChallengeDifficulty;
  metadata?: any;
}

export interface ChallengeCreationData {
  userId: string;
  type: ChallengeType;
  difficulty?: ChallengeDifficulty;
  customQuestion?: ChallengeQuestion;
  expiryMinutes?: number;
  maxAttempts?: number;
  ipAddress?: string;
  userAgent?: string;
}

export interface ChallengeVerificationData {
  challengeCode: string;
  answer: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface ChallengeResult {
  success: boolean;
  challengeId?: string;
  challengeCode?: string;
  question?: string;
  difficulty?: ChallengeDifficulty;
  attemptsRemaining?: number;
  expiresAt?: Date;
  message: string;
  userUnlocked?: boolean;
}

export class ChallengeService {
  private challengeRepo: Repository<Challenge>;
  private userRepo: Repository<User>;
  private auditRepo: Repository<AuditLog>;
  private dataSource: DataSource;

  // Pre-defined challenge questions by difficulty
  private readonly challengeQuestions = {
    [ChallengeDifficulty.EASY]: [
      { question: "What is 2 + 2?", answer: "4" },
      { question: "What color do you get when you mix red and white?", answer: "pink" },
      { question: "How many days are in a week?", answer: "7" },
      { question: "What is the capital of France?", answer: "paris" },
    ],
    [ChallengeDifficulty.MEDIUM]: [
      { question: "What is 15 x 8?", answer: "120" },
      { question: "In what year did World War II end?", answer: "1945" },
      { question: "What is the square root of 64?", answer: "8" },
      { question: "Complete this sequence: 2, 4, 8, 16, ?", answer: "32" },
    ],
    [ChallengeDifficulty.HARD]: [
      { question: "What is the 7th prime number?", answer: "17" },
      { question: "In binary, what is 25 in decimal?", answer: "11001" },
      { question: "What is the chemical symbol for gold?", answer: "au" },
      { question: "Solve: (5 + 3) × 2 - 4 ÷ 2", answer: "14" },
    ],
    [ChallengeDifficulty.CAPTCHA]: [
      { question: "Enter the following exactly: 'Xy7#mK'", answer: "Xy7#mK" },
      { question: "Type 'VERIFY' in all capitals", answer: "VERIFY" },
      { question: "Enter the numbers only from: abc123def456", answer: "123456" },
    ]
  };

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.challengeRepo = dataSource.getRepository(Challenge);
    this.userRepo = dataSource.getRepository(User);
    this.auditRepo = dataSource.getRepository(AuditLog);
  }

  /**
   * Create a new challenge for a user
   */
  async createChallenge(data: ChallengeCreationData): Promise<ChallengeResult> {
    try {
      // Check if user exists
      const user = await this.userRepo.findOne({ where: { id: data.userId } });
      if (!user) {
        return {
          success: false,
          message: 'User not found'
        };
      }

      // Cancel any pending challenges of the same type
      await this.cancelPendingChallenges(data.userId, data.type);

      // Determine challenge question
      const difficulty = data.difficulty || ChallengeDifficulty.MEDIUM;
      const challengeQuestion = data.customQuestion || this.getRandomQuestion(difficulty);

      // Generate unique challenge code
      const challengeCode = this.generateChallengeCode();

      // Set expiry time
      const expiryMinutes = data.expiryMinutes || 30;
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);

      // Create challenge
      const challenge = this.challengeRepo.create({
        challengeCode,
        type: data.type,
        difficulty,
        question: challengeQuestion.question,
        expectedAnswer: challengeQuestion.answer.toLowerCase().trim(),
        metadata: challengeQuestion.metadata,
        maxAttempts: data.maxAttempts || 3,
        expiresAt,
        userId: data.userId,
        requestIp: data.ipAddress,
        userAgent: data.userAgent,
        status: ChallengeStatus.PENDING
      });

      const savedChallenge = await this.challengeRepo.save(challenge);

      // Log challenge creation
      await this.logAudit({
        action: AuditAction.OTP_GENERATED, // Using existing enum, ideally would add CHALLENGE_CREATED
        result: AuditResult.SUCCESS,
        userId: data.userId,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        details: {
          challengeId: savedChallenge.id,
          challengeType: data.type,
          difficulty
        }
      });

      return {
        success: true,
        challengeId: savedChallenge.id,
        challengeCode: savedChallenge.challengeCode,
        question: savedChallenge.question,
        difficulty: savedChallenge.difficulty,
        attemptsRemaining: savedChallenge.maxAttempts,
        expiresAt: savedChallenge.expiresAt,
        message: 'Challenge created successfully'
      };

    } catch (error) {
      console.error('Error creating challenge:', error);
      return {
        success: false,
        message: 'Failed to create challenge'
      };
    }
  }

  /**
   * Verify challenge response
   */
  async verifyChallenge(data: ChallengeVerificationData): Promise<ChallengeResult> {
    try {
      // Find challenge
      const challenge = await this.challengeRepo.findOne({
        where: { 
          challengeCode: data.challengeCode,
          status: ChallengeStatus.PENDING
        },
        relations: ['user']
      });

      if (!challenge) {
        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          details: {
            challengeCode: data.challengeCode,
            error: 'Challenge not found or expired'
          }
        });

        return {
          success: false,
          message: 'Invalid or expired challenge code'
        };
      }

      // Check if challenge is still valid
      if (!challenge.canAttempt()) {
        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          userId: challenge.userId,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          details: {
            challengeId: challenge.id,
            error: challenge.isExpired() ? 'Challenge expired' : 'Max attempts exceeded'
          }
        });

        return {
          success: false,
          message: challenge.isExpired() ? 'Challenge has expired' : 'Maximum attempts exceeded'
        };
      }

      // Increment attempt count
      challenge.incrementAttempt();

      // Normalize answer for comparison
      const userAnswer = data.answer.toLowerCase().trim();
      const expectedAnswer = challenge.expectedAnswer.toLowerCase().trim();

      if (userAnswer === expectedAnswer) {
        // Challenge successful
        challenge.complete('Correct answer provided');
        await this.challengeRepo.save(challenge);

        // Handle post-challenge actions based on type
        let userUnlocked = false;
        if (challenge.type === ChallengeType.ACCOUNT_UNLOCK) {
          userUnlocked = await this.unlockUserAccount(challenge.userId);
        }

        await this.logAudit({
          action: AuditAction.OTP_VALIDATED,
          result: AuditResult.SUCCESS,
          userId: challenge.userId,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          details: {
            challengeId: challenge.id,
            challengeType: challenge.type,
            userUnlocked
          }
        });

        return {
          success: true,
          challengeId: challenge.id,
          message: 'Challenge completed successfully',
          userUnlocked
        };

      } else {
        // Challenge failed
        await this.challengeRepo.save(challenge);

        const attemptsRemaining = challenge.maxAttempts - challenge.attemptCount;

        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          userId: challenge.userId,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          details: {
            challengeId: challenge.id,
            attemptsRemaining,
            finalFailure: attemptsRemaining === 0
          }
        });

        return {
          success: false,
          challengeId: challenge.id,
          attemptsRemaining,
          message: attemptsRemaining > 0 
            ? `Incorrect answer. ${attemptsRemaining} attempts remaining.`
            : 'Challenge failed. Maximum attempts exceeded.'
        };
      }

    } catch (error) {
      console.error('Error verifying challenge:', error);
      return {
        success: false,
        message: 'Failed to verify challenge'
      };
    }
  }

  /**
   * Create account unlock challenge when user is locked
   */
  async createAccountUnlockChallenge(userId: string, ipAddress?: string, userAgent?: string): Promise<ChallengeResult> {
    return this.createChallenge({
      userId,
      type: ChallengeType.ACCOUNT_UNLOCK,
      difficulty: ChallengeDifficulty.MEDIUM,
      expiryMinutes: 60, // 1 hour to complete
      maxAttempts: 5, // More attempts for unlock challenges
      ipAddress,
      userAgent
    });
  }

  /**
   * Trigger account lockout and create unlock challenge
   */
  async triggerAccountLockout(userId: string, reason: string = 'Multiple failed login attempts', ipAddress?: string, userAgent?: string): Promise<ChallengeResult> {
    try {
      // Lock the user account
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) {
        return {
          success: false,
          message: 'User not found'
        };
      }

      // Set lockout time (24 hours from now)
      const lockoutTime = new Date();
      lockoutTime.setHours(lockoutTime.getHours() + 24);

      user.status = UserStatus.LOCKED;
      user.lockedUntil = lockoutTime;
      await this.userRepo.save(user);

      // Log account lockout
      await this.logAudit({
        action: AuditAction.ACCOUNT_LOCKED,
        result: AuditResult.SUCCESS,
        userId,
        ipAddress,
        userAgent,
        details: {
          reason,
          lockedUntil: lockoutTime,
          triggerType: 'automatic'
        }
      });

      // Create unlock challenge
      const challengeResult = await this.createAccountUnlockChallenge(userId, ipAddress, userAgent);

      return {
        ...challengeResult,
        message: `Account locked due to ${reason.toLowerCase()}. Complete the challenge to unlock your account.`
      };

    } catch (error) {
      console.error('Error triggering account lockout:', error);
      return {
        success: false,
        message: 'Failed to trigger account lockout'
      };
    }
  }

  /**
   * Get active challenges for a user
   */
  async getUserActiveChallenges(userId: string): Promise<Challenge[]> {
    return this.challengeRepo.find({
      where: { 
        userId,
        status: ChallengeStatus.PENDING
      },
      order: { createdAt: 'DESC' }
    });
  }

  /**
   * Cancel pending challenges of a specific type
   */
  private async cancelPendingChallenges(userId: string, type: ChallengeType): Promise<void> {
    await this.challengeRepo.update(
      { 
        userId,
        type,
        status: ChallengeStatus.PENDING
      },
      { 
        status: ChallengeStatus.CANCELLED,
        completionReason: 'New challenge created'
      }
    );
  }

  /**
   * Unlock user account
   */
  private async unlockUserAccount(userId: string): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) return false;

      user.status = UserStatus.ACTIVE;
      user.lockedUntil = null;
      user.failedLoginAttempts = 0;
      await this.userRepo.save(user);

      await this.logAudit({
        action: AuditAction.ACCOUNT_UNLOCKED,
        result: AuditResult.SUCCESS,
        userId,
        details: {
          unlockMethod: 'challenge_completion'
        }
      });

      return true;
    } catch (error) {
      console.error('Error unlocking user account:', error);
      return false;
    }
  }

  /**
   * Generate random challenge question
   */
  private getRandomQuestion(difficulty: ChallengeDifficulty): ChallengeQuestion {
    const questions = this.challengeQuestions[difficulty];
    const randomIndex = Math.floor(Math.random() * questions.length);
    const selected = questions[randomIndex];
    
    if (!selected) {
      throw new Error('No challenge questions available');
    }
    
    return {
      question: selected.question,
      answer: selected.answer,
      difficulty
    };
  }

  /**
   * Generate unique challenge code
   */
  private generateChallengeCode(): string {
    return `CHAL-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  }

  /**
   * Clean up expired challenges
   */
  async cleanupExpiredChallenges(): Promise<number> {
    try {
      const result = await this.challengeRepo.update(
        {
          status: ChallengeStatus.PENDING,
          expiresAt: { $lt: new Date() } as any
        },
        { status: ChallengeStatus.EXPIRED }
      );
      return result.affected || 0;
    } catch (error) {
      console.error('Error cleaning up challenges:', error);
      return 0;
    }
  }

  /**
   * Create audit log entry
   */
  private async logAudit(auditData: {
    action: AuditAction;
    result: AuditResult;
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
    details?: any;
  }): Promise<void> {
    try {
      const auditLog = this.auditRepo.create({
        ...auditData,
        details: auditData.details ? JSON.stringify(auditData.details) : undefined
      });
      await this.auditRepo.save(auditLog);
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }
}
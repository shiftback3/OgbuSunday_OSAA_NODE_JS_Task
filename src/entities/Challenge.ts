import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { User } from './User.js';

export enum ChallengeType {
  ACCOUNT_UNLOCK = 'account_unlock',
  SECURITY_VERIFICATION = 'security_verification',
  PASSWORD_RESET = 'password_reset',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  MULTI_DEVICE_LOGIN = 'multi_device_login'
}

export enum ChallengeStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled'
}

export enum ChallengeDifficulty {
  EASY = 'easy',
  MEDIUM = 'medium',
  HARD = 'hard',
  CAPTCHA = 'captcha'
}

@Entity('challenges')
@Index(['userId', 'type', 'status'])
@Index(['challengeCode'])
@Index(['expiresAt', 'status'])
export class Challenge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true, length: 100 })
  challengeCode!: string;

  @Column({ 
    type: 'simple-enum',
    enum: ChallengeType
  })
  type!: ChallengeType;

  @Column({ 
    type: 'simple-enum',
    enum: ChallengeStatus,
    default: ChallengeStatus.PENDING
  })
  status!: ChallengeStatus;

  @Column({ 
    type: 'simple-enum',
    enum: ChallengeDifficulty,
    default: ChallengeDifficulty.MEDIUM
  })
  difficulty!: ChallengeDifficulty;

  @Column({ type: 'text' })
  question!: string;

  @Column({ type: 'varchar', length: 255 })
  expectedAnswer!: string;

  @Column({ type: 'json', nullable: true })
  metadata?: any; // Store additional challenge data

  @Column({ type: 'integer', default: 0 })
  attemptCount!: number;

  @Column({ type: 'integer', default: 3 })
  maxAttempts!: number;

  @Column({ type: 'datetime' })
  expiresAt!: Date;

  @Column({ type: 'varchar', length: 45, nullable: true })
  requestIp?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @Column({ type: 'datetime', nullable: true })
  completedAt?: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  completionReason?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @ManyToOne(() => User, user => user.challenges)
  user!: User;

  @Column({ type: 'varchar' })
  userId!: string;

  // Helper methods
  isExpired(): boolean {
    return this.expiresAt <= new Date();
  }

  isPending(): boolean {
    return this.status === ChallengeStatus.PENDING && !this.isExpired();
  }

  canAttempt(): boolean {
    return this.isPending() && this.attemptCount < this.maxAttempts;
  }

  incrementAttempt(): void {
    this.attemptCount++;
    if (this.attemptCount >= this.maxAttempts) {
      this.status = ChallengeStatus.FAILED;
    }
  }

  complete(reason?: string): void {
    this.status = ChallengeStatus.COMPLETED;
    this.completedAt = new Date();
    this.completionReason = reason;
  }

  fail(reason?: string): void {
    this.status = ChallengeStatus.FAILED;
    this.completionReason = reason;
  }

  cancel(reason?: string): void {
    this.status = ChallengeStatus.CANCELLED;
    this.completionReason = reason;
  }

  expire(): void {
    this.status = ChallengeStatus.EXPIRED;
  }
}
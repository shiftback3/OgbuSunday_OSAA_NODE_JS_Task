import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { User } from './User.js';

export enum AuditAction {
  USER_REGISTRATION = 'user_registration',
  USER_LOGIN = 'user_login',
  USER_LOGIN_FAILED = 'user_login_failed',
  USER_LOGOUT = 'user_logout',
  OTP_GENERATED = 'otp_generated',
  OTP_VALIDATED = 'otp_validated',
  OTP_FAILED = 'otp_failed',
  ACCOUNT_LOCKED = 'account_locked',
  ACCOUNT_UNLOCKED = 'account_unlocked',
  PASSWORD_CHANGED = 'password_changed',
  PROFILE_UPDATED = 'profile_updated',
  USER_STATUS_UPDATED = 'user_status_updated'
}

export enum AuditResult {
  SUCCESS = 'success',
  FAILURE = 'failure',
  WARNING = 'warning'
}

@Entity('audit_logs')
@Index(['userId', 'action', 'createdAt'])
@Index(['ipAddress', 'createdAt'])
@Index(['result', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ 
    type: 'simple-enum',
    enum: AuditAction
  })
  action!: AuditAction;

  @Column({ 
    type: 'simple-enum',
    enum: AuditResult
  })
  result!: AuditResult;

  @Column({ type: 'varchar', length: 36, nullable: true })
  userId?: string;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ipAddress?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent?: string;

  @Column({ type: 'text', nullable: true })
  details?: string; // JSON string for additional details

  @Column({ type: 'varchar', length: 100, nullable: true })
  resource?: string; // Resource being accessed (endpoint, etc.)

  @Column({ type: 'varchar', length: 50, nullable: true })
  sessionId?: string;

  @Column({ type: 'integer', nullable: true })
  responseTime?: number; // Response time in milliseconds

  @CreateDateColumn()
  createdAt!: Date;

  @ManyToOne(() => User, user => user.auditLogs, { onDelete: 'SET NULL' })
  user?: User;

  // Helper method to parse details
  getDetails(): any {
    try {
      return this.details ? JSON.parse(this.details) : null;
    } catch {
      return null;
    }
  }

  // Helper method to set details
  setDetails(data: any): void {
    this.details = data ? JSON.stringify(data) : undefined;
  }
}
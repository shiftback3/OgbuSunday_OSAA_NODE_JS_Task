import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { User } from './User.js';

export enum OTPType {
  REGISTRATION = 'registration',
  LOGIN = 'login',
  PASSWORD_RESET = 'password_reset',
  PHONE_VERIFICATION = 'phone_verification',
  EMAIL_VERIFICATION = 'email_verification'
}

export enum OTPChannel {
  TELEGRAM = 'telegram',
  WHATSAPP = 'whatsapp',
  SMS = 'sms',
  EMAIL = 'email'
}

export enum OTPStatus {
  PENDING = 'pending',
  USED = 'used',
  EXPIRED = 'expired',
  FAILED = 'failed'
}

@Entity('otps')
@Index(['code', 'userId', 'type'], { unique: false })
@Index(['expiresAt'])
export class OTP {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 6 })
  code!: string;

  @Column({ 
    type: 'simple-enum',
    enum: OTPType
  })
  type!: OTPType;

  @Column({ 
    type: 'simple-enum',
    enum: OTPChannel
  })
  channel!: OTPChannel;

  @Column({ 
    type: 'simple-enum',
    enum: OTPStatus,
    default: OTPStatus.PENDING
  })
  status!: OTPStatus;

  @Column({ type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  recipient?: string; // Phone number, email, or telegram/whatsapp identifier

  @Column({ type: 'datetime' })
  expiresAt!: Date;

  @Column({ type: 'datetime', nullable: true })
  usedAt?: Date;

  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  @Column({ type: 'varchar', length: 45, nullable: true })
  requestIp?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @ManyToOne(() => User, user => user.otps, { onDelete: 'CASCADE' })
  user!: User;

  // Helper methods
  isExpired(): boolean {
    return new Date() > this.expiresAt;
  }

  isValid(): boolean {
    return this.status === OTPStatus.PENDING && !this.isExpired();
  }

  canRetry(): boolean {
    return this.attempts < 3;
  }
}
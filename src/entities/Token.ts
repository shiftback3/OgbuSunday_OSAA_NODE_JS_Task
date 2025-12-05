import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, Index } from 'typeorm';
import { User } from './User.js';

export enum TokenType {
  ACCESS = 'access',
  REFRESH = 'refresh',
  PASSWORD_RESET = 'password_reset',
  EMAIL_VERIFICATION = 'email_verification'
}

export enum TokenStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  USED = 'used'
}

@Entity('tokens')
@Index(['token'])
@Index(['userId', 'type', 'status'])
@Index(['expiresAt', 'status'])
export class Token {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  token!: string;

  @Column({ 
    type: 'simple-enum',
    enum: TokenType
  })
  type!: TokenType;

  @Column({ 
    type: 'simple-enum',
    enum: TokenStatus,
    default: TokenStatus.ACTIVE
  })
  status!: TokenStatus;

  @Column({ type: 'datetime' })
  expiresAt!: Date;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ipAddress?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  deviceId?: string;

  @Column({ type: 'datetime', nullable: true })
  lastUsedAt?: Date;

  @Column({ type: 'datetime', nullable: true })
  revokedAt?: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  revokedReason?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @ManyToOne(() => User, user => user.tokens)
  user!: User;

  @Column({ type: 'varchar' })
  userId!: string;

  // Helper methods
  isActive(): boolean {
    return this.status === TokenStatus.ACTIVE && this.expiresAt > new Date();
  }

  isExpired(): boolean {
    return this.expiresAt <= new Date();
  }

  isRevoked(): boolean {
    return this.status === TokenStatus.REVOKED;
  }

  canRefresh(): boolean {
    return this.type === TokenType.REFRESH && this.isActive();
  }

  revoke(reason?: string): void {
    this.status = TokenStatus.REVOKED;
    this.revokedAt = new Date();
    this.revokedReason = reason;
  }

  markUsed(): void {
    this.status = TokenStatus.USED;
    this.lastUsedAt = new Date();
  }

  updateLastUsed(): void {
    this.lastUsedAt = new Date();
  }
}
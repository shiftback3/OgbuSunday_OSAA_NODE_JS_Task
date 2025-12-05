import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToMany, JoinTable } from 'typeorm';
import { OTP } from './OTP';
import { AuditLog } from './AuditLog';
import { Role } from './Role.js';
import { Token } from './Token.js';
import { Challenge } from './Challenge.js';

export enum UserStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  LOCKED = 'locked'
}

@Entity('users')
@Index(['username'], { unique: true })
@Index(['email'], { unique: true })
@Index(['phoneNumber'], { unique: true })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true, length: 50 })
  username!: string;

  @Column({ type: 'varchar', unique: true, length: 100 })
  email!: string;

  @Column({ type: 'varchar', unique: true, length: 20 })
  phoneNumber!: string;

  @Column({ type: 'varchar', length: 255 })
  hashedPassword!: string;

  @Column({ type: 'date' })
  dateOfBirth!: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  firstName?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lastName?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  referralCode?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  referredBy?: string;

  @Column({ 
    type: 'simple-enum',
    enum: UserStatus,
    default: UserStatus.PENDING
  })
  status!: UserStatus;

  @Column({ type: 'boolean', default: false })
  isEmailVerified!: boolean;

  @Column({ type: 'boolean', default: false })
  isPhoneVerified!: boolean;

  @Column({ type: 'integer', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'datetime', nullable: true })
  lockedUntil?: Date | null;

  @Column({ type: 'datetime', nullable: true })
  lastLoginAt?: Date;

  @Column({ type: 'varchar', length: 45, nullable: true })
  lastLoginIp?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => OTP, otp => otp.user)
  otps!: OTP[];

  @OneToMany(() => AuditLog, auditLog => auditLog.user)
  auditLogs!: AuditLog[];

  @OneToMany(() => Token, token => token.user)
  tokens!: Token[];

  @OneToMany(() => Challenge, challenge => challenge.user)
  challenges!: Challenge[];

  @ManyToMany(() => Role, role => role.users)
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'userId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'roleId', referencedColumnName: 'id' }
  })
  roles!: Role[];

  // Helper methods
  isLocked(): boolean {
    return this.lockedUntil != null && this.lockedUntil > new Date();
  }

  isVerified(): boolean {
    return this.isEmailVerified || this.isPhoneVerified;
  }

  hasRole(roleName: string): boolean {
    return this.roles?.some(role => role.name === roleName && role.isActive) || false;
  }

  hasPermission(permissionName: string): boolean {
    return this.roles?.some(role => 
      role.isActive && role.hasPermission(permissionName)
    ) || false;
  }

  getRoleNames(): string[] {
    return this.roles?.filter(r => r.isActive).map(r => r.name) || [];
  }

  getAllPermissions(): string[] {
    const permissions = new Set<string>();
    this.roles?.forEach(role => {
      if (role.isActive) {
        role.getPermissionNames().forEach(permission => permissions.add(permission));
      }
    });
    return Array.from(permissions);
  }

  getHighestRolePriority(): number {
    return this.roles?.filter(r => r.isActive).reduce((max, role) => 
      Math.max(max, role.priority), 0
    ) || 0;
  }
}
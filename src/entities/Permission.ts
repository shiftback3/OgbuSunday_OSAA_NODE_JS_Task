import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToMany } from 'typeorm';
import { Role } from './Role.js';

export enum DefaultPermissions {
  // User management
  USER_READ = 'user:read',
  USER_WRITE = 'user:write',
  USER_DELETE = 'user:delete',
  USER_ADMIN = 'user:admin',
  
  // OTP management
  OTP_GENERATE = 'otp:generate',
  OTP_VERIFY = 'otp:verify',
  OTP_ADMIN = 'otp:admin',
  
  // Authentication
  AUTH_LOGIN = 'auth:login',
  AUTH_REFRESH = 'auth:refresh',
  AUTH_REVOKE = 'auth:revoke',
  
  // System administration
  SYSTEM_CONFIG = 'system:config',
  SYSTEM_LOGS = 'system:logs',
  SYSTEM_HEALTH = 'system:health',
  
  // Audit and monitoring
  AUDIT_READ = 'audit:read',
  AUDIT_ADMIN = 'audit:admin',
  
  // File operations
  FILE_UPLOAD = 'file:upload',
  FILE_DELETE = 'file:delete',
  FILE_ADMIN = 'file:admin'
}

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true, length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  resource?: string; // e.g., 'users', 'system', 'files'

  @Column({ type: 'varchar', length: 50, nullable: true })
  action?: string; // e.g., 'read', 'write', 'delete'

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @ManyToMany(() => Role, role => role.permissions)
  roles!: Role[];

  // Helper method to check if permission matches pattern
  matches(resource: string, action: string): boolean {
    return this.resource === resource && this.action === action;
  }
}
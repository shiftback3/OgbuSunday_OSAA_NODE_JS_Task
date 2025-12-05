import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToMany, JoinTable } from 'typeorm';
import { Permission } from './Permission.js';
import { User } from './User.js';

export enum DefaultRoles {
  USER = 'user',
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  SUPER_ADMIN = 'super_admin'
}

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true, length: 50 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'integer', default: 0 })
  priority!: number; // Higher number = higher priority

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @ManyToMany(() => Permission, permission => permission.roles)
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'roleId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permissionId', referencedColumnName: 'id' }
  })
  permissions!: Permission[];

  @ManyToMany(() => User, user => user.roles)
  users!: User[];

  // Helper methods
  hasPermission(permissionName: string): boolean {
    return this.permissions?.some(permission => 
      permission.name === permissionName && permission.isActive
    ) || false;
  }

  getPermissionNames(): string[] {
    return this.permissions?.filter(p => p.isActive).map(p => p.name) || [];
  }
}
import { Repository, DataSource } from 'typeorm';
import { Role, DefaultRoles } from '../entities/Role.js';
import { Permission, DefaultPermissions } from '../entities/Permission.js';
import { User } from '../entities/User.js';

export interface RolePermissionMapping {
  [key: string]: DefaultPermissions[];
}

export class RoleService {
  private roleRepo: Repository<Role>;
  private permissionRepo: Repository<Permission>;
  private userRepo: Repository<User>;
  private dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.roleRepo = dataSource.getRepository(Role);
    this.permissionRepo = dataSource.getRepository(Permission);
    this.userRepo = dataSource.getRepository(User);
  }

  /**
   * Initialize default roles and permissions
   */
  async initializeDefaultRolesAndPermissions(): Promise<void> {
    await this.createDefaultPermissions();
    await this.createDefaultRoles();
  }

  /**
   * Create default permissions
   */
  private async createDefaultPermissions(): Promise<void> {
    const permissions = Object.values(DefaultPermissions);
    
    for (const permissionName of permissions) {
      const existing = await this.permissionRepo.findOne({ 
        where: { name: permissionName } 
      });
      
      if (!existing) {
        const [resource, action] = permissionName.split(':');
        const permission = this.permissionRepo.create({
          name: permissionName,
          description: `Permission to ${action} ${resource}`,
          resource,
          action,
          isActive: true
        });
        
        await this.permissionRepo.save(permission);
      }
    }
  }

  /**
   * Create default roles with their permissions
   */
  private async createDefaultRoles(): Promise<void> {
    const rolePermissions: RolePermissionMapping = {
      [DefaultRoles.USER]: [
        DefaultPermissions.AUTH_LOGIN,
        DefaultPermissions.AUTH_REFRESH,
        DefaultPermissions.OTP_GENERATE,
        DefaultPermissions.OTP_VERIFY,
        DefaultPermissions.USER_READ, // Can read own profile
        DefaultPermissions.FILE_UPLOAD
      ],
      [DefaultRoles.MODERATOR]: [
        DefaultPermissions.AUTH_LOGIN,
        DefaultPermissions.AUTH_REFRESH,
        DefaultPermissions.OTP_GENERATE,
        DefaultPermissions.OTP_VERIFY,
        DefaultPermissions.OTP_ADMIN,
        DefaultPermissions.USER_READ,
        DefaultPermissions.USER_WRITE,
        DefaultPermissions.AUDIT_READ,
        DefaultPermissions.SYSTEM_HEALTH,
        DefaultPermissions.FILE_UPLOAD,
        DefaultPermissions.FILE_DELETE
      ],
      [DefaultRoles.ADMIN]: [
        DefaultPermissions.AUTH_LOGIN,
        DefaultPermissions.AUTH_REFRESH,
        DefaultPermissions.AUTH_REVOKE,
        DefaultPermissions.OTP_GENERATE,
        DefaultPermissions.OTP_VERIFY,
        DefaultPermissions.OTP_ADMIN,
        DefaultPermissions.USER_READ,
        DefaultPermissions.USER_WRITE,
        DefaultPermissions.USER_DELETE,
        DefaultPermissions.USER_ADMIN,
        DefaultPermissions.AUDIT_READ,
        DefaultPermissions.AUDIT_ADMIN,
        DefaultPermissions.SYSTEM_CONFIG,
        DefaultPermissions.SYSTEM_LOGS,
        DefaultPermissions.SYSTEM_HEALTH,
        DefaultPermissions.FILE_UPLOAD,
        DefaultPermissions.FILE_DELETE,
        DefaultPermissions.FILE_ADMIN
      ],
      [DefaultRoles.SUPER_ADMIN]: Object.values(DefaultPermissions)
    };

    const priorities = {
      [DefaultRoles.USER]: 1,
      [DefaultRoles.MODERATOR]: 5,
      [DefaultRoles.ADMIN]: 10,
      [DefaultRoles.SUPER_ADMIN]: 100
    };

    for (const [roleName, permissionNames] of Object.entries(rolePermissions)) {
      let role = await this.roleRepo.findOne({ 
        where: { name: roleName },
        relations: ['permissions']
      });

      if (!role) {
        role = this.roleRepo.create({
          name: roleName,
          description: `Default ${roleName} role`,
          isActive: true,
          priority: priorities[roleName as DefaultRoles] || 1
        });
        role = await this.roleRepo.save(role);
      }

      // Get permissions for this role
      const permissions = await this.permissionRepo.find({
        where: permissionNames.map(name => ({ name }))
      });

      // Update role permissions
      role.permissions = permissions;
      await this.roleRepo.save(role);
    }
  }

  /**
   * Assign default role to user
   */
  async assignDefaultRole(userId: string, roleName: DefaultRoles = DefaultRoles.USER): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        relations: ['roles']
      });

      if (!user) {
        return false;
      }

      const role = await this.roleRepo.findOne({
        where: { name: roleName, isActive: true }
      });

      if (!role) {
        return false;
      }

      // Check if user already has this role
      if (!user.roles.some(r => r.id === role.id)) {
        user.roles.push(role);
        await this.userRepo.save(user);
      }

      return true;
    } catch (error) {
      console.error('Error assigning role:', error);
      return false;
    }
  }

  /**
   * Get user with roles and permissions
   */
  async getUserWithRoles(userId: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: { id: userId },
      relations: ['roles', 'roles.permissions']
    });
  }

  /**
   * Check if user has specific permission
   */
  async userHasPermission(userId: string, permission: string): Promise<boolean> {
    const user = await this.getUserWithRoles(userId);
    return user?.hasPermission(permission) || false;
  }

  /**
   * Check if user has specific role
   */
  async userHasRole(userId: string, roleName: string): Promise<boolean> {
    const user = await this.getUserWithRoles(userId);
    return user?.hasRole(roleName) || false;
  }

  /**
   * Get all roles with their permissions
   */
  async getAllRoles(): Promise<Role[]> {
    return this.roleRepo.find({
      relations: ['permissions'],
      where: { isActive: true }
    });
  }

  /**
   * Get all permissions
   */
  async getAllPermissions(): Promise<Permission[]> {
    return this.permissionRepo.find({
      where: { isActive: true }
    });
  }

  /**
   * Assign role to user
   */
  async assignRole(userId: string, roleName: string): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        relations: ['roles']
      });

      const role = await this.roleRepo.findOne({
        where: { name: roleName, isActive: true }
      });

      if (!user || !role) {
        return false;
      }

      if (!user.roles.some(r => r.id === role.id)) {
        user.roles.push(role);
        await this.userRepo.save(user);
      }

      return true;
    } catch (error) {
      console.error('Error assigning role:', error);
      return false;
    }
  }

  /**
   * Remove role from user
   */
  async removeRole(userId: string, roleName: string): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        relations: ['roles']
      });

      if (!user) {
        return false;
      }

      user.roles = user.roles.filter(role => role.name !== roleName);
      await this.userRepo.save(user);
      return true;
    } catch (error) {
      console.error('Error removing role:', error);
      return false;
    }
  }
}
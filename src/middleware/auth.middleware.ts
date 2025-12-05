import type { Request, Response, NextFunction } from 'express';
import { DataSource } from 'typeorm';
import { JWTService } from '../services/jwt.service.js';
import type { TokenPayload } from '../services/jwt.service.js';
import { RoleService } from '../services/role.service.js';
import { TokenType } from '../entities/Token.js';
import { AuditAction, AuditResult } from '../entities/AuditLog.js';

// Extend Express Request to include user information
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
      clientInfo?: {
        ipAddress: string;
        userAgent?: string;
        deviceId?: string;
      };
    }
  }
}

export class AuthMiddleware {
  private jwtService: JWTService;
  private roleService: RoleService;

  constructor(dataSource: DataSource) {
    this.jwtService = new JWTService(dataSource);
    this.roleService = new RoleService(dataSource);
  }

  /**
   * Extract client information from request
   */
  extractClientInfo = (req: Request, res: Response, next: NextFunction): void => {
    req.clientInfo = {
      ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent'),
      deviceId: req.get('X-Device-ID') || this.jwtService.generateDeviceId(req.get('User-Agent'))
    };
    next();
  };

  /**
   * Verify JWT token and populate user information
   */
  authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Access token required',
          error: 'MISSING_TOKEN'
        });
        return;
      }

      // Verify token
      const payload = await this.jwtService.verifyToken(token, TokenType.ACCESS);
      if (!payload) {
        res.status(401).json({
          success: false,
          message: 'Invalid or expired token',
          error: 'INVALID_TOKEN'
        });
        return;
      }

      // Add user information to request
      req.user = payload;
      next();
    } catch (error) {
      console.error('Authentication error:', error);
      res.status(500).json({
        success: false,
        message: 'Authentication failed',
        error: 'AUTH_ERROR'
      });
    }
  };

  /**
   * Optional authentication - doesn't fail if no token provided
   */
  optionalAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (token) {
        const payload = await this.jwtService.verifyToken(token, TokenType.ACCESS);
        if (payload) {
          req.user = payload;
        }
      }
      next();
    } catch (error) {
      // Continue without authentication
      next();
    }
  };

  /**
   * Require specific role
   */
  requireRole = (roleName: string | string[]) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
          error: 'NOT_AUTHENTICATED'
        });
        return;
      }

      const requiredRoles = Array.isArray(roleName) ? roleName : [roleName];
      const userRoles = req.user.roles || [];

      const hasRole = requiredRoles.some(role => userRoles.includes(role));

      if (!hasRole) {
        res.status(403).json({
          success: false,
          message: `Insufficient permissions. Required role(s): ${requiredRoles.join(', ')}`,
          error: 'INSUFFICIENT_ROLE',
          required: requiredRoles,
          current: userRoles
        });
        return;
      }

      next();
    };
  };

  /**
   * Require specific permission
   */
  requirePermission = (permissionName: string | string[]) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
          error: 'NOT_AUTHENTICATED'
        });
        return;
      }

      const requiredPermissions = Array.isArray(permissionName) ? permissionName : [permissionName];
      const userPermissions = req.user.permissions || [];

      const hasPermission = requiredPermissions.some(permission => 
        userPermissions.includes(permission)
      );

      if (!hasPermission) {
        res.status(403).json({
          success: false,
          message: `Insufficient permissions. Required: ${requiredPermissions.join(', ')}`,
          error: 'INSUFFICIENT_PERMISSION',
          required: requiredPermissions,
          current: userPermissions
        });
        return;
      }

      next();
    };
  };

  /**
   * Resource-based authorization (user can only access their own resources)
   */
  requireOwnership = (userIdParam: string = 'userId') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
          error: 'NOT_AUTHENTICATED'
        });
        return;
      }

      const targetUserId = req.params[userIdParam] || req.body[userIdParam];
      const currentUserId = req.user.userId;

      // Allow admins to access any resource
      const isAdmin = req.user.roles?.includes('admin') || req.user.roles?.includes('super_admin');

      if (!isAdmin && targetUserId !== currentUserId) {
        res.status(403).json({
          success: false,
          message: 'You can only access your own resources',
          error: 'RESOURCE_OWNERSHIP_REQUIRED'
        });
        return;
      }

      next();
    };
  };

  /**
   * Rate limiting based on user role
   */
  roleBasedRateLimit = () => {
    const limits = {
      'super_admin': 1000,
      'admin': 500,
      'moderator': 200,
      'user': 100
    };

    return (req: Request, res: Response, next: NextFunction): void => {
      // This is a placeholder for role-based rate limiting
      // In a real implementation, you'd integrate with redis or similar
      const userRole = req.user?.roles?.[0] || 'user';
      const limit = limits[userRole as keyof typeof limits] || limits.user;
      
      // Add rate limit info to response headers
      res.setHeader('X-RateLimit-Limit', limit.toString());
      res.setHeader('X-RateLimit-Role', userRole);
      
      next();
    };
  };

  /**
   * Security headers middleware
   */
  securityHeaders = (req: Request, res: Response, next: NextFunction): void => {
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    
    // Remove server information
    res.removeHeader('X-Powered-By');
    
    next();
  };

  /**
   * Audit logging middleware
   */
  auditLog = (action: AuditAction, resource?: string) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      // Store original json method
      const originalJson = res.json;
      
      // Override json method to capture response
      res.json = function(body: any) {
        // Log the action based on response status
        const result = res.statusCode >= 400 ? AuditResult.FAILURE : AuditResult.SUCCESS;
        
        // Here you would log to your audit system
        console.log(`AUDIT: ${action} - ${result} - User: ${req.user?.userId || 'anonymous'} - IP: ${req.clientInfo?.ipAddress} - Resource: ${resource || req.path}`);
        
        // Call original json method
        return originalJson.call(this, body);
      };
      
      next();
    };
  };

  /**
   * Development-only middleware to bypass authentication
   */
  devBypass = () => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (process.env.NODE_ENV === 'development' && req.query.dev_bypass === 'true') {
        console.warn('⚠️  Development bypass activated - Authentication skipped');
        next();
        return;
      }
      
      this.authenticate(req, res, next);
    };
  };
}

/**
 * Factory function to create auth middleware with DataSource
 */
export function createAuthMiddleware(dataSource: DataSource) {
  return new AuthMiddleware(dataSource);
}
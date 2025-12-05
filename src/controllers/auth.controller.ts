import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { UserService } from '../services/user.service.js';
import { JWTService } from '../services/jwt.service.js';
import { RoleService } from '../services/role.service.js';
import { BaseController } from './base.controller.js';

interface AuthenticatedRequest extends Request {
  validatedBody?: any;
}

export class AuthController extends BaseController {
  private userService: UserService;
  private jwtService: JWTService;
  private roleService: RoleService;

  constructor(dataSource: DataSource) {
    super(dataSource);
    this.userService = new UserService(dataSource);
    this.jwtService = new JWTService(dataSource);
    this.roleService = new RoleService(dataSource);
  }

  /**
   * Register a new user with OTP verification
   */
  register = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const registrationData = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    this.logAction('USER_REGISTRATION_ATTEMPT', undefined, { 
      username: registrationData?.username,
      email: registrationData?.email,
      ipAddress 
    });

    const result = await this.userService.registerUser(
      registrationData, 
      ipAddress, 
      userAgent
    );

    if (result.success) {
      this.successResponse(res, {
        userId: result.userId,
        otpId: result.otpId,
        expiresIn: '10 minutes'
      }, result.message, 201);
    } else {
      this.errorResponse(res, result.message, 400, result.errors);
    }
  });

  /**
   * Authenticate user and initiate MFA if required
   */
  login = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const loginData = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    this.logAction('USER_LOGIN_ATTEMPT', undefined, {
      identifier: loginData?.identifier,
      ipAddress
    });

    const result = await this.userService.loginUser(
      loginData,
      ipAddress,
      userAgent
    );

    if (result.success) {
      if (result.requiresMFA) {
        this.successResponse(res, {
          requiresMFA: true,
          otpId: result.otpId,
          expiresIn: '5 minutes'
        }, result.message);
      } else {
        // Generate JWT token pair for successful login
        const user = await this.roleService.getUserWithRoles(result.userId!);
        if (user) {
          const clientInfo = {
            ipAddress,
            userAgent,
            deviceId: req.headers['x-device-id'] as string
          };
          
          const tokenPair = await this.jwtService.generateTokenPair(user, clientInfo);
          
          this.successResponse(res, {
            requiresMFA: false,
            accessToken: tokenPair.accessToken,
            refreshToken: tokenPair.refreshToken,
            tokenType: 'Bearer',
            expiresIn: Math.floor((tokenPair.accessTokenExpiry.getTime() - Date.now()) / 1000),
            userId: result.userId,
            userInfo: {
              id: user.id,
              username: user.username,
              email: user.email,
              roles: user.getRoleNames(),
              permissions: user.getAllPermissions()
            }
          }, result.message);
        } else {
          this.errorResponse(res, 'User not found after login', 500);
        }
      }
    } else {
      const statusCode = result.lockoutTime ? 423 : 401;
      const response: any = {
        success: false,
        message: result.message,
        timestamp: new Date().toISOString()
      };
      
      if (result.lockoutTime) {
        response.lockoutTime = result.lockoutTime;
      }
      
      res.status(statusCode).json(response);
    }
  });

  /**
   * Verify OTP code for registration or MFA
   */
  verifyOTP = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { otpId, code } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    this.logAction('OTP_VERIFICATION_ATTEMPT', undefined, {
      otpId,
      ipAddress
    });

    const result = await this.userService.verifyOTP(
      otpId,
      code,
      ipAddress,
      userAgent
    );

    if (result.success) {
      this.successResponse(res, {
        token: result.token,
        userId: result.userId
      }, result.message);
    } else {
      this.errorResponse(res, result.message, 400);
    }
  });

  /**
   * Resend OTP for registration or MFA
   */
  resendOTP = this.asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { otpId } = req.body;
    const { ipAddress } = this.getClientInfo(req);
    
    const errors = this.validateRequiredFields(req.body, ['otpId']);
    if (errors.length > 0) {
      this.errorResponse(res, 'Validation failed', 400, errors);
      return;
    }

    this.logAction('OTP_RESEND_REQUEST', undefined, {
      otpId,
      ipAddress
    });

    // Implementation for resending OTP would go here
    // For demo purposes, we'll simulate it
    
    this.successResponse(res, {
      expiresIn: '5 minutes'
    }, 'OTP resent successfully');
  });

  /**
   * Get user authentication status
   */
  getStatus = this.asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { userId } = req.params;
    const { ipAddress } = this.getClientInfo(req);
    
    this.logAction('STATUS_CHECK', userId, { ipAddress });
    
    // In a real implementation, verify the token first
    // const userRepo = this.dataSource.getRepository(User);
    // const user = await userRepo.findOne({ where: { id: userId } });
    
    this.successResponse(res, {
      isAuthenticated: true,
      isVerified: true, // This would be based on actual user data
      lastLogin: new Date().toISOString()
    }, 'Status retrieved successfully');
  });

  /**
   * User logout
   */
  logout = this.asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { userId } = req.body;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    this.logAction('USER_LOGOUT', userId, { ipAddress });

    // In a real implementation, you would:
    // 1. Invalidate the JWT token (add to blacklist)
    // 2. Clear any session data
    // 3. Log the logout event

    this.successResponse(res, {
      timestamp: new Date().toISOString()
    }, 'Logout successful');
  });

  /**
   * Change user password
   */
  changePassword = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { currentPassword, newPassword } = req.validatedBody;
    const { userId } = req.params;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    const errors = this.validateRequiredFields(req.validatedBody, ['currentPassword', 'newPassword']);
    if (errors.length > 0) {
      this.errorResponse(res, 'Validation failed', 400, errors);
      return;
    }

    this.logAction('PASSWORD_CHANGE_ATTEMPT', userId, { ipAddress });

    // Implementation would go here for password change
    // This would involve:
    // 1. Verify current password
    // 2. Hash new password
    // 3. Update database
    // 4. Log the password change event
    // 5. Optionally invalidate all existing sessions

    this.successResponse(res, {
      timestamp: new Date().toISOString()
    }, 'Password changed successfully');
  });

  /**
   * Request password reset
   */
  requestPasswordReset = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { identifier } = req.validatedBody; // email, phone, or username
    const { ipAddress, userAgent } = this.getClientInfo(req);

    const errors = this.validateRequiredFields(req.validatedBody, ['identifier']);
    if (errors.length > 0) {
      this.errorResponse(res, 'Validation failed', 400, errors);
      return;
    }

    this.logAction('PASSWORD_RESET_REQUEST', undefined, {
      identifier,
      ipAddress
    });

    // Implementation would:
    // 1. Find user by identifier
    // 2. Generate password reset OTP
    // 3. Send OTP via preferred channel
    // 4. Log the password reset request

    this.successResponse(res, {
      otpId: 'generated-otp-id',
      expiresIn: '15 minutes'
    }, 'Password reset OTP sent successfully');
  });

  /**
   * Reset password with OTP
   */
  resetPassword = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { otpId, code, newPassword } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    const errors = this.validateRequiredFields(req.validatedBody, ['otpId', 'code', 'newPassword']);
    if (errors.length > 0) {
      this.errorResponse(res, 'Validation failed', 400, errors);
      return;
    }

    this.logAction('PASSWORD_RESET_COMPLETION', undefined, {
      otpId,
      ipAddress
    });

    // Implementation would:
    // 1. Verify OTP
    // 2. Hash new password
    // 3. Update user password
    // 4. Log password reset completion
    // 5. Optionally invalidate all existing sessions

    this.successResponse(res, {
      timestamp: new Date().toISOString()
    }, 'Password reset successfully');
  });

  /**
   * Refresh access token using refresh token
   */
  refreshToken = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { refreshToken } = req.validatedBody;
    const { ipAddress, userAgent } = this.getClientInfo(req);

    if (!refreshToken) {
      return this.errorResponse(res, 'Refresh token is required', 400);
    }

    const clientInfo = {
      ipAddress,
      userAgent,
      deviceId: req.headers['x-device-id'] as string
    };

    const tokenPair = await this.jwtService.refreshAccessToken(refreshToken, clientInfo);

    if (!tokenPair) {
      return this.errorResponse(res, 'Invalid or expired refresh token', 401);
    }

    this.logAction('TOKEN_REFRESHED', undefined, { ipAddress });

    this.successResponse(res, {
      accessToken: tokenPair.accessToken,
      refreshToken: tokenPair.refreshToken,
      tokenType: 'Bearer',
      expiresIn: Math.floor((tokenPair.accessTokenExpiry.getTime() - Date.now()) / 1000)
    }, 'Token refreshed successfully');
  });

  /**
   * Enhanced logout with token revocation
   */
  enhancedLogout = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { refreshToken, allDevices } = req.validatedBody;
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const { ipAddress } = this.getClientInfo(req);

    let revokedCount = 0;

    // Revoke current access token
    if (accessToken) {
      await this.jwtService.revokeToken(accessToken, 'User logout');
      revokedCount++;
    }

    // Revoke refresh token
    if (refreshToken) {
      await this.jwtService.revokeToken(refreshToken, 'User logout');
      revokedCount++;
    }

    // Revoke all user tokens if requested
    if (allDevices && req.user?.userId) {
      const allRevoked = await this.jwtService.revokeAllUserTokens(req.user.userId, 'Logout from all devices');
      revokedCount = allRevoked;
    }

    this.logAction('USER_LOGOUT', req.user?.userId, { 
      ipAddress,
      allDevices,
      revokedTokens: revokedCount
    });

    this.successResponse(res, { 
      revokedTokens: revokedCount 
    }, allDevices ? 'Logged out from all devices' : 'Logged out successfully');
  });

  /**
   * Get current user profile with roles and permissions
   */
  profile = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.user) {
      return this.errorResponse(res, 'Authentication required', 401);
    }

    const user = await this.roleService.getUserWithRoles(req.user.userId);
    if (!user) {
      return this.errorResponse(res, 'User not found', 404);
    }

    const { hashedPassword, ...userProfile } = user;

    this.successResponse(res, {
      ...userProfile,
      roles: user.getRoleNames(),
      permissions: user.getAllPermissions(),
      tokenInfo: {
        userId: req.user.userId,
        tokenId: req.user.tokenId,
        roles: req.user.roles,
        permissions: req.user.permissions
      }
    }, 'Profile retrieved successfully');
  });

  /**
   * Get user's active sessions/tokens
   */
  sessions = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.user) {
      return this.errorResponse(res, 'Authentication required', 401);
    }

    const tokens = await this.jwtService.getUserActiveTokens(req.user.userId);
    
    const sessions = tokens.map(token => ({
      id: token.id,
      type: token.type,
      createdAt: token.createdAt,
      lastUsedAt: token.lastUsedAt,
      expiresAt: token.expiresAt,
      ipAddress: token.ipAddress,
      userAgent: token.userAgent,
      deviceId: token.deviceId,
      isActive: token.isActive()
    }));

    this.successResponse(res, { sessions }, 'Active sessions retrieved');
  });

  /**
   * Revoke specific token (admin operation)
   */
  revokeToken = this.asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { token, reason } = req.validatedBody;
    const { ipAddress } = this.getClientInfo(req);

    if (!token) {
      return this.errorResponse(res, 'Token is required', 400);
    }

    const success = await this.jwtService.revokeToken(token, reason || 'Manual revocation by admin');

    this.logAction('TOKEN_REVOKED', req.user?.userId, {
      ipAddress,
      reason: reason || 'Manual revocation by admin',
      success,
      adminAction: true
    });

    if (success) {
      this.successResponse(res, { revoked: true }, 'Token revoked successfully');
    } else {
      this.errorResponse(res, 'Token not found or already revoked', 404);
    }
  });
}
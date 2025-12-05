import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { Repository, DataSource } from 'typeorm';
import { Token, TokenType, TokenStatus } from '../entities/Token.js';
import { User } from '../entities/User.js';

export interface TokenPayload {
  userId: string;
  username: string;
  email: string;
  roles: string[];
  permissions: string[];
  tokenId: string;
  type: TokenType;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiry: Date;
  refreshTokenExpiry: Date;
}

export interface ClientInfo {
  ipAddress?: string;
  userAgent?: string;
  deviceId?: string;
}

export class JWTService {
  private tokenRepo: Repository<Token>;
  private userRepo: Repository<User>;
  private dataSource: DataSource;
  
  // Token configuration
  private readonly ACCESS_TOKEN_SECRET: string;
  private readonly REFRESH_TOKEN_SECRET: string;
  private readonly ACCESS_TOKEN_EXPIRY: string;
  private readonly REFRESH_TOKEN_EXPIRY: string;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.tokenRepo = dataSource.getRepository(Token);
    this.userRepo = dataSource.getRepository(User);
    
    // Load from environment or use defaults
    this.ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_SECRET || 'access_secret_key_change_in_production';
    this.REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || 'refresh_secret_key_change_in_production';
    this.ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
    this.REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';
  }

  /**
   * Generate JWT token pair (access + refresh)
   */
  async generateTokenPair(user: User, clientInfo: ClientInfo = {}): Promise<TokenPair> {
    // Generate unique token IDs
    const accessTokenId = crypto.randomUUID();
    const refreshTokenId = crypto.randomUUID();

    // Calculate expiry dates
    const accessTokenExpiry = new Date();
    accessTokenExpiry.setMinutes(accessTokenExpiry.getMinutes() + 15); // 15 minutes

    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + 7); // 7 days

    // Create token payload
    const payload: TokenPayload = {
      userId: user.id,
      username: user.username,
      email: user.email,
      roles: user.getRoleNames(),
      permissions: user.getAllPermissions(),
      tokenId: accessTokenId,
      type: TokenType.ACCESS
    };

    // Generate JWT tokens
    const accessToken = jwt.sign(payload, this.ACCESS_TOKEN_SECRET as string, {
      expiresIn: this.ACCESS_TOKEN_EXPIRY as string,
      issuer: 'user-auth-api',
      audience: 'user-client'
    } as SignOptions);

    const refreshPayload = { ...payload, tokenId: refreshTokenId, type: TokenType.REFRESH };
    const refreshToken = jwt.sign(refreshPayload, this.REFRESH_TOKEN_SECRET as string, {
      expiresIn: this.REFRESH_TOKEN_EXPIRY as string,
      issuer: 'user-auth-api',
      audience: 'user-client'
    } as SignOptions);

    // Store tokens in database
    await Promise.all([
      this.storeToken({
        id: accessTokenId,
        token: accessToken,
        type: TokenType.ACCESS,
        userId: user.id,
        expiresAt: accessTokenExpiry,
        ...clientInfo
      }),
      this.storeToken({
        id: refreshTokenId,
        token: refreshToken,
        type: TokenType.REFRESH,
        userId: user.id,
        expiresAt: refreshTokenExpiry,
        ...clientInfo
      })
    ]);

    return {
      accessToken,
      refreshToken,
      accessTokenExpiry,
      refreshTokenExpiry
    };
  }

  /**
   * Verify JWT token
   */
  async verifyToken(token: string, type: TokenType = TokenType.ACCESS): Promise<TokenPayload | null> {
    try {
      const secret = type === TokenType.ACCESS ? this.ACCESS_TOKEN_SECRET : this.REFRESH_TOKEN_SECRET;
      const decoded = jwt.verify(token, secret) as TokenPayload;

      // Check if token exists and is active in database
      const tokenRecord = await this.tokenRepo.findOne({
        where: { 
          token,
          type,
          status: TokenStatus.ACTIVE
        }
      });

      if (!tokenRecord || !tokenRecord.isActive()) {
        return null;
      }

      // Update last used timestamp
      tokenRecord.updateLastUsed();
      await this.tokenRepo.save(tokenRecord);

      return decoded;
    } catch (error) {
      return null;
    }
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken: string, clientInfo: ClientInfo = {}): Promise<TokenPair | null> {
    try {
      // Verify refresh token
      const payload = await this.verifyToken(refreshToken, TokenType.REFRESH);
      if (!payload) {
        return null;
      }

      // Get user with current roles and permissions
      const user = await this.userRepo.findOne({
        where: { id: payload.userId },
        relations: ['roles', 'roles.permissions']
      });

      if (!user) {
        return null;
      }

      // Revoke old refresh token
      await this.revokeToken(refreshToken, 'Token refreshed');

      // Generate new token pair
      return this.generateTokenPair(user, clientInfo);
    } catch (error) {
      console.error('Error refreshing token:', error);
      return null;
    }
  }

  /**
   * Revoke token
   */
  async revokeToken(token: string, reason: string = 'Manual revocation'): Promise<boolean> {
    try {
      const tokenRecord = await this.tokenRepo.findOne({ where: { token } });
      if (tokenRecord) {
        tokenRecord.revoke(reason);
        await this.tokenRepo.save(tokenRecord);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error revoking token:', error);
      return false;
    }
  }

  /**
   * Revoke all tokens for user
   */
  async revokeAllUserTokens(userId: string, reason: string = 'Logout all devices'): Promise<number> {
    try {
      const result = await this.tokenRepo.update(
        { userId, status: TokenStatus.ACTIVE },
        { 
          status: TokenStatus.REVOKED,
          revokedAt: new Date(),
          revokedReason: reason
        }
      );
      return result.affected || 0;
    } catch (error) {
      console.error('Error revoking user tokens:', error);
      return 0;
    }
  }

  /**
   * Store token in database
   */
  private async storeToken(tokenData: {
    id: string;
    token: string;
    type: TokenType;
    userId: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
    deviceId?: string;
  }): Promise<Token> {
    const token = this.tokenRepo.create({
      id: tokenData.id,
      token: tokenData.token,
      type: tokenData.type,
      userId: tokenData.userId,
      expiresAt: tokenData.expiresAt,
      status: TokenStatus.ACTIVE,
      ipAddress: tokenData.ipAddress,
      userAgent: tokenData.userAgent,
      deviceId: tokenData.deviceId
    });

    return this.tokenRepo.save(token);
  }

  /**
   * Clean up expired tokens
   */
  async cleanupExpiredTokens(): Promise<number> {
    try {
      const result = await this.tokenRepo.update(
        { 
          status: TokenStatus.ACTIVE,
          expiresAt: { $lt: new Date() } as any
        },
        { status: TokenStatus.EXPIRED }
      );
      return result.affected || 0;
    } catch (error) {
      console.error('Error cleaning up tokens:', error);
      return 0;
    }
  }

  /**
   * Get user active tokens
   */
  async getUserActiveTokens(userId: string): Promise<Token[]> {
    return this.tokenRepo.find({
      where: { 
        userId,
        status: TokenStatus.ACTIVE
      },
      order: { createdAt: 'DESC' }
    });
  }

  /**
   * Check if token is blacklisted
   */
  async isTokenBlacklisted(token: string): Promise<boolean> {
    const tokenRecord = await this.tokenRepo.findOne({ 
      where: { token }
    });
    return tokenRecord ? tokenRecord.isRevoked() || tokenRecord.isExpired() : true;
  }

  /**
   * Generate secure device ID
   */
  generateDeviceId(userAgent?: string, additionalInfo?: string): string {
    const data = `${userAgent || 'unknown'}-${additionalInfo || 'device'}-${Date.now()}`;
    return crypto.createHash('sha256').update(data).digest('hex').substring(0, 16);
  }

  /**
   * Decode token without verification (for debugging)
   */
  decodeToken(token: string): any {
    try {
      return jwt.decode(token);
    } catch (error) {
      return null;
    }
  }
}
import { Repository, DataSource } from 'typeorm';
import { User, UserStatus } from '../entities/User.js';
import { OTP, OTPType, OTPChannel, OTPStatus } from '../entities/OTP.js';
import { AuditLog, AuditAction, AuditResult } from '../entities/AuditLog.js';
import { RoleService } from './role.service.js';
import { ChallengeService } from './challenge.service.js';
import { JWTService } from './jwt.service.js';
import { DefaultRoles } from '../entities/Role.js';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

export interface RegistrationData {
  username: string;
  email: string;
  phoneNumber: string;
  password: string;
  dateOfBirth: Date;
  firstName?: string;
  lastName?: string;
  referralCode?: string;
  preferredOTPChannel: OTPChannel;
}

export interface RegistrationResult {
  success: boolean;
  userId?: string;
  message: string;
  otpId?: string;
  errors?: string[];
}

export interface LoginData {
  identifier: string; // username, email, or phone
  password: string;
}

export interface LoginResult {
  success: boolean;
  requiresMFA: boolean;
  userId?: string;
  token?: string;
  message: string;
  otpId?: string;
  lockoutTime?: Date;
}

export class UserService {
  private userRepo: Repository<User>;
  private otpRepo: Repository<OTP>;
  private auditRepo: Repository<AuditLog>;
  private roleService: RoleService;
  private challengeService: ChallengeService;
  private jwtService: JWTService;
  private dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
    this.roleService = new RoleService(dataSource);
    this.challengeService = new ChallengeService(dataSource);
    this.jwtService = new JWTService(dataSource);
    this.userRepo = dataSource.getRepository(User);
    this.otpRepo = dataSource.getRepository(OTP);
    this.auditRepo = dataSource.getRepository(AuditLog);
  }

  async registerUser(data: RegistrationData, ipAddress?: string, userAgent?: string): Promise<RegistrationResult> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Check for duplicate username, email, or phone
      const duplicateChecks = await Promise.all([
        this.userRepo.findOne({ where: { username: data.username } }),
        this.userRepo.findOne({ where: { email: data.email } }),
        this.userRepo.findOne({ where: { phoneNumber: data.phoneNumber } })
      ]);

      const errors: string[] = [];
      if (duplicateChecks[0]) errors.push('Username already exists');
      if (duplicateChecks[1]) errors.push('Email already exists');
      if (duplicateChecks[2]) errors.push('Phone number already exists');

      if (errors.length > 0) {
        await this.logAudit({
          action: AuditAction.USER_REGISTRATION,
          result: AuditResult.FAILURE,
          ipAddress,
          userAgent,
          details: { errors, username: data.username, email: data.email }
        });
        return { success: false, message: 'Validation failed', errors };
      }

      // Validate referral code if provided
      if (data.referralCode) {
        const referrer = await this.userRepo.findOne({ 
          where: { username: data.referralCode } 
        });
        if (!referrer) {
          errors.push('Invalid referral code');
          return { success: false, message: 'Invalid referral code', errors };
        }
      }

      // Hash the password
      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(data.password, saltRounds);

      // Create user
      const user = this.userRepo.create({
        username: data.username,
        email: data.email,
        phoneNumber: data.phoneNumber,
        hashedPassword,
        dateOfBirth: data.dateOfBirth,
        firstName: data.firstName,
        lastName: data.lastName,
        referralCode: data.referralCode,
        referredBy: data.referralCode,
        status: UserStatus.PENDING
      });

      await queryRunner.manager.save(user);

      // Assign default user role
      await this.roleService.assignDefaultRole(user.id, DefaultRoles.USER);

      // Generate OTP for verification
      const otpCode = this.generateOTPCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      const otp = this.otpRepo.create({
        code: otpCode,
        type: OTPType.REGISTRATION,
        channel: data.preferredOTPChannel,
        userId: user.id,
        recipient: data.preferredOTPChannel === OTPChannel.EMAIL ? data.email : data.phoneNumber,
        expiresAt,
        requestIp: ipAddress,
        userAgent
      });

      await queryRunner.manager.save(otp);

      // Log successful registration
      await this.logAudit({
        action: AuditAction.USER_REGISTRATION,
        result: AuditResult.SUCCESS,
        userId: user.id,
        ipAddress,
        userAgent,
        details: { 
          username: data.username, 
          email: data.email,
          otpChannel: data.preferredOTPChannel 
        }
      });

      await queryRunner.commitTransaction();

      // Load OTP with user relation for email template
      const otpWithUser = await this.otpRepo.findOne({
        where: { id: otp.id },
        relations: ['user']
      });

      // Send OTP
      await this.sendOTP(otpWithUser || otp);

      return {
        success: true,
        userId: user.id,
        otpId: otp.id,
        message: `Registration successful. OTP sent via ${data.preferredOTPChannel}`
      };

    } catch (error) {
      await queryRunner.rollbackTransaction();
      
      await this.logAudit({
        action: AuditAction.USER_REGISTRATION,
        result: AuditResult.FAILURE,
        ipAddress,
        userAgent,
        details: { 
          error: error instanceof Error ? error.message : 'Unknown error',
          username: data.username 
        }
      });

      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async loginUser(data: LoginData, ipAddress?: string, userAgent?: string): Promise<LoginResult> {
    try {
      // Find user by username, email, or phone
      const user = await this.userRepo.createQueryBuilder('user')
        .where('user.username = :identifier OR user.email = :identifier OR user.phoneNumber = :identifier', 
               { identifier: data.identifier })
        .getOne();

      if (!user) {
        await this.logAudit({
          action: AuditAction.USER_LOGIN_FAILED,
          result: AuditResult.FAILURE,
          ipAddress,
          userAgent,
          details: { identifier: data.identifier, reason: 'User not found' }
        });
        return { success: false, requiresMFA: false, message: 'Invalid credentials' };
      }

      // Check if account is locked
      if (user.isLocked()) {
        await this.logAudit({
          action: AuditAction.USER_LOGIN_FAILED,
          result: AuditResult.FAILURE,
          userId: user.id,
          ipAddress,
          userAgent,
          details: { reason: 'Account locked', lockoutTime: user.lockedUntil }
        });
        return { 
          success: false, 
          requiresMFA: false, 
          message: 'Account is locked', 
          lockoutTime: user.lockedUntil || undefined 
        };
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(data.password, user.hashedPassword);

      if (!isValidPassword) {
        // Increment failed attempts
        user.failedLoginAttempts += 1;
        
        // Lock account after 5 failed attempts
        if (user.failedLoginAttempts >= 5) {
          user.lockedUntil = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
          user.status = UserStatus.LOCKED;
          
          await this.logAudit({
            action: AuditAction.ACCOUNT_LOCKED,
            result: AuditResult.WARNING,
            userId: user.id,
            ipAddress,
            userAgent,
            details: { 
              reason: 'Too many failed login attempts',
              failedAttempts: user.failedLoginAttempts 
            }
          });

          // Create unlock challenge when account is locked
          try {
            await this.challengeService.createAccountUnlockChallenge(user.id, ipAddress, userAgent);
          } catch (error) {
            console.error('Failed to create unlock challenge:', error);
          }
        }

        await this.userRepo.save(user);

        await this.logAudit({
          action: AuditAction.USER_LOGIN_FAILED,
          result: AuditResult.FAILURE,
          userId: user.id,
          ipAddress,
          userAgent,
          details: { 
            reason: 'Invalid password',
            failedAttempts: user.failedLoginAttempts 
          }
        });

        return { 
          success: false, 
          requiresMFA: false, 
          message: 'Invalid credentials',
          lockoutTime: user.lockedUntil || undefined 
        };
      }

      // Reset failed attempts on successful password verification
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      user.lastLoginAt = new Date();
      user.lastLoginIp = ipAddress;
      
      if (user.status === UserStatus.LOCKED) {
        user.status = UserStatus.ACTIVE;
      }

      await this.userRepo.save(user);

      // Check if MFA is required (for verified users)
      if (user.isVerified()) {
        // Generate MFA OTP
        const otpCode = this.generateOTPCode();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const otp = this.otpRepo.create({
          code: otpCode,
          type: OTPType.LOGIN,
          channel: user.isPhoneVerified ? OTPChannel.SMS : OTPChannel.EMAIL,
          userId: user.id,
          recipient: user.isPhoneVerified ? user.phoneNumber : user.email,
          expiresAt,
          requestIp: ipAddress,
          userAgent
        });

        await this.otpRepo.save(otp);

        await this.logAudit({
          action: AuditAction.OTP_GENERATED,
          result: AuditResult.SUCCESS,
          userId: user.id,
          ipAddress,
          userAgent,
          details: { 
            otpType: OTPType.LOGIN,
            channel: otp.channel 
          }
        });

        // Send OTP
        await this.sendOTP(otp);

        return {
          success: true,
          requiresMFA: true,
          userId: user.id,
          otpId: otp.id,
          message: `MFA required. OTP sent via ${otp.channel}`
        };
      }

      // For unverified users, complete login without MFA
      await this.logAudit({
        action: AuditAction.USER_LOGIN,
        result: AuditResult.SUCCESS,
        userId: user.id,
        ipAddress,
        userAgent,
        details: { loginMethod: 'password_only' }
      });

      // Load user with roles for JWT token generation
      const userWithRoles = await this.userRepo.findOne({
        where: { id: user.id },
        relations: ['roles', 'roles.permissions']
      });

      if (!userWithRoles) {
        throw new Error('User not found');
      }

      // Generate JWT token pair
      const tokenPair = await this.jwtService.generateTokenPair(userWithRoles, { ipAddress, userAgent });

      return {
        success: true,
        requiresMFA: false,
        userId: user.id,
        token: tokenPair.accessToken,
        message: 'Login successful'
      };

    } catch (error) {
      await this.logAudit({
        action: AuditAction.USER_LOGIN_FAILED,
        result: AuditResult.FAILURE,
        ipAddress,
        userAgent,
        details: { 
          error: error instanceof Error ? error.message : 'Unknown error',
          identifier: data.identifier 
        }
      });

      throw error;
    }
  }

  async verifyOTP(otpId: string, code: string, ipAddress?: string, userAgent?: string): Promise<{ success: boolean; message: string; token?: string; userId?: string }> {
    try {
      const otp = await this.otpRepo.findOne({
        where: { id: otpId },
        relations: ['user']
      });

      if (!otp) {
        return { success: false, message: 'Invalid OTP request' };
      }

      // Check if OTP is still valid
      if (!otp.isValid()) {
        otp.status = OTPStatus.EXPIRED;
        await this.otpRepo.save(otp);

        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          userId: otp.userId,
          ipAddress,
          userAgent,
          details: { reason: 'OTP expired', otpType: otp.type }
        });

        return { success: false, message: 'OTP has expired' };
      }

      // Check retry attempts
      if (!otp.canRetry()) {
        otp.status = OTPStatus.FAILED;
        await this.otpRepo.save(otp);

        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          userId: otp.userId,
          ipAddress,
          userAgent,
          details: { reason: 'Too many attempts', otpType: otp.type }
        });

        return { success: false, message: 'OTP validation failed. Too many attempts.' };
      }

      // Verify the code
      if (otp.code !== code) {
        otp.attempts += 1;
        await this.otpRepo.save(otp);

        await this.logAudit({
          action: AuditAction.OTP_FAILED,
          result: AuditResult.FAILURE,
          userId: otp.userId,
          ipAddress,
          userAgent,
          details: { 
            reason: 'Invalid code', 
            otpType: otp.type,
            attempts: otp.attempts 
          }
        });

        return { success: false, message: 'Invalid OTP code' };
      }

      // Mark OTP as used
      otp.status = OTPStatus.USED;
      otp.usedAt = new Date();
      await this.otpRepo.save(otp);

      // Update user status based on OTP type
      const user = otp.user;
      
      if (otp.type === OTPType.REGISTRATION) {
        if (otp.channel === OTPChannel.EMAIL) {
          user.isEmailVerified = true;
        } else {
          user.isPhoneVerified = true;
        }
        
        if (user.isVerified()) {
          user.status = UserStatus.ACTIVE;
        }
        
        await this.userRepo.save(user);
      }

      // Fetch user with roles for JWT token generation
      const userWithRoles = await this.userRepo.findOne({
        where: { id: user.id },
        relations: ['roles', 'roles.permissions']
      });

      if (!userWithRoles) {
        throw new Error('User not found');
      }

      await this.logAudit({
        action: AuditAction.OTP_VALIDATED,
        result: AuditResult.SUCCESS,
        userId: otp.userId,
        ipAddress,
        userAgent,
        details: { otpType: otp.type, channel: otp.channel }
      });

      // Generate JWT token pair for verified user
      const tokenPair = await this.jwtService.generateTokenPair(userWithRoles, { ipAddress, userAgent });

      return {
        success: true,
        message: 'OTP verified successfully',
        token: tokenPair.accessToken,
        userId: user.id
      };

    } catch (error) {
      await this.logAudit({
        action: AuditAction.OTP_FAILED,
        result: AuditResult.FAILURE,
        ipAddress,
        userAgent,
        details: { 
          error: error instanceof Error ? error.message : 'Unknown error',
          otpId 
        }
      });

      throw error;
    }
  }

  private generateOTPCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }



  private async sendOTP(otp: OTP): Promise<void> {
    console.log(`Sending OTP ${otp.code} via ${otp.channel} to ${otp.recipient}`);
    
    try {
      switch (otp.channel) {
        case OTPChannel.EMAIL:
          await this.sendEmailOTP(otp);
          break;
        
        case OTPChannel.SMS:
          await this.sendSMSOTP(otp);
          break;
        
        case OTPChannel.WHATSAPP:// @TODO
          await this.sendWhatsAppOTP(otp);
          break;
        
        case OTPChannel.TELEGRAM:
          await this.sendTelegramOTP(otp);
          break;
        
        default:
          throw new Error(`Unsupported OTP channel: ${otp.channel}`);
      }
      
      console.log(`✓ OTP sent successfully via ${otp.channel} to ${otp.recipient}`);
    } catch (error) {
      console.error(`✗ Failed to send OTP via ${otp.channel}:`, error);
      throw error;
    }
  }

  private async sendEmailOTP(otp: OTP): Promise<void> {
    const nodemailer = await import('nodemailer');
    const ejs = await import('ejs');
    const path = await import('path');
    const { fileURLToPath } = await import('url');
    
    // Get current file directory
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const templatePath = path.join(__dirname, '../../views/email/otp.ejs');
    
    // Configure email transporter using environment variables
    const transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST || 'smtp.mailtrap.io',
      port: parseInt(process.env.MAIL_PORT || '2525'),
      secure: process.env.MAIL_ENCRYPTION === 'ssl',
      auth: {
        user: process.env.MAIL_USERNAME,
        pass: process.env.MAIL_PASSWORD,
      },
      tls: {
        rejectUnauthorized: process.env.MAIL_ENCRYPTION === 'tls',
      }
    });

    // Calculate expiry time in minutes
    const expiryMinutes = Math.floor((otp.expiresAt.getTime() - Date.now()) / 60000);
    
    // Fetch user details for personalization
    let userName = '';
    if (otp.user) {
      userName = otp.user.firstName 
        ? `${otp.user.firstName}${otp.user.lastName ? ' ' + otp.user.lastName : ''}`
        : otp.user.username;
    }

    // Render EJS template
    const html = await ejs.renderFile(templatePath, {
      otpCode: otp.code,
      otpType: otp.type,
      expiryMinutes,
      recipient: otp.recipient,
      userName,
      appName: process.env.MAIL_FROM_NAME || 'App Security',
    });

    const mailOptions = {
      from: `${process.env.MAIL_FROM_NAME || 'App Security'} <${process.env.MAIL_FROM_ADDRESS || 'noreply@app.com'}>`,
      to: otp.recipient,
      subject: this.getEmailSubject(otp.type),
      html,
      text: `Your verification code is: ${otp.code}. This code will expire in ${expiryMinutes} minutes. If you didn't request this code, please ignore this email.`,
    };

    await transporter.sendMail(mailOptions);
  }

  private getEmailSubject(otpType: OTPType): string {
    switch (otpType) {
      case OTPType.REGISTRATION:
        return 'Welcome! Verify Your Account';
      case OTPType.LOGIN:
        return 'Login Verification Code';
      case OTPType.PASSWORD_RESET:
        return 'Password Reset Verification';
      default:
        return 'Your Verification Code';
    }
  }

  private async sendSMSOTP(otp: OTP): Promise<void> {
    // Using Twilio as an example - you'll need to install twilio package
    // For now, we'll use a generic HTTP approach
    const axios = (await import('axios')).default;
    
    const smsApiUrl = process.env.SMS_API_URL;
    const smsApiKey = process.env.SMS_API_KEY;
    
    if (!smsApiUrl || !smsApiKey) {
      console.warn('SMS API not configured. OTP would be sent via SMS in production.');
      console.log(`[SMS Mock] Code: ${otp.code} to ${otp.recipient}`);
      return;
    }

    const message = `Your verification code is: ${otp.code}. Valid for ${Math.floor((otp.expiresAt.getTime() - Date.now()) / 60000)} minutes.`;
    
    await axios.post(smsApiUrl, {
      to: otp.recipient,
      message: message,
      apiKey: smsApiKey,
    });
  }

  private async sendWhatsAppOTP(otp: OTP): Promise<void> {
    // Using WhatsApp Business API
    const axios = (await import('axios')).default;
    
    const whatsappApiUrl = process.env.WHATSAPP_API_URL;
    const whatsappToken = process.env.WHATSAPP_API_TOKEN;
    
    if (!whatsappApiUrl || !whatsappToken) {
      console.warn('WhatsApp API not configured. OTP would be sent via WhatsApp in production.');
      console.log(`[WhatsApp Mock] Code: ${otp.code} to ${otp.recipient}`);
      return;
    }

    const message = `🔐 *Verification Code*\n\nYour code is: *${otp.code}*\n\nValid for ${Math.floor((otp.expiresAt.getTime() - Date.now()) / 60000)} minutes.\n\nDo not share this code with anyone.`;
    
    await axios.post(
      whatsappApiUrl,
      {
        messaging_product: 'whatsapp',
        to: (otp.recipient || '').replace('+', ''),
        type: 'text',
        text: { body: message },
      },
      {
        headers: {
          'Authorization': `Bearer ${whatsappToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
  }

  private async sendTelegramOTP(otp: OTP): Promise<void> {
    // Using Telegram Bot API
    const axios = (await import('axios')).default;
    
    const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
    
    if (!telegramBotToken) {
      console.warn('Telegram Bot not configured. OTP would be sent via Telegram in production.');
      console.log(`[Telegram Mock] Code: ${otp.code} to ${otp.recipient}`);
      return;
    }

    const message = `🔐 *Verification Code*\n\nYour code is: \`${otp.code}\`\n\nValid for ${Math.floor((otp.expiresAt.getTime() - Date.now()) / 60000)} minutes.\n\n⚠️ Do not share this code with anyone.`;
    
    await axios.post(
      `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
      {
        chat_id: otp.recipient,
        text: message,
        parse_mode: 'Markdown',
      }
    );
  }

  private async logAudit(auditData: {
    action: AuditAction;
    result: AuditResult;
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
    details?: any;
    resource?: string;
    sessionId?: string;
  }): Promise<void> {
    try {
      const auditLog = this.auditRepo.create({
        ...auditData,
        details: auditData.details ? JSON.stringify(auditData.details) : undefined
      });
      
      await this.auditRepo.save(auditLog);
    } catch (error) {
      // Log audit failures to console as fallback
      console.error('Failed to create audit log:', error);
    }
  }

  /**
   * Find users with pagination and filtering
   */
  async findUsers(options: {
    page: number;
    limit: number;
    status?: UserStatus;
    search?: string;
  }): Promise<{
    users: Partial<User>[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const { page, limit, status, search } = options;
    const skip = (page - 1) * limit;

    let query = this.userRepo.createQueryBuilder('user');

    // Filter by status
    if (status) {
      query = query.where('user.status = :status', { status });
    }

    // Search functionality
    if (search) {
      const searchCondition = status ? 'AND' : 'WHERE';
      query = query[searchCondition.toLowerCase() as 'where' | 'andWhere'](
        '(user.username LIKE :search OR user.email LIKE :search OR user.firstName LIKE :search OR user.lastName LIKE :search)',
        { search: `%${search}%` }
      );
    }

    // Get total count for pagination
    const total = await query.getCount();

    // Apply pagination and get results
    const users = await query
      .select([
        'user.id',
        'user.username', 
        'user.email',
        'user.phoneNumber',
        'user.firstName',
        'user.lastName',
        'user.status',
        'user.isEmailVerified',
        'user.isPhoneVerified',
        'user.createdAt',
        'user.lastLoginAt',
        'user.failedLoginAttempts',
        'user.lockedUntil'
      ])
      .skip(skip)
      .take(limit)
      .orderBy('user.createdAt', 'DESC')
      .getMany();

    const totalPages = Math.ceil(total / limit);

    return {
      users,
      total,
      page,
      totalPages
    };
  }

  /**
   * Find user by ID with detailed information
   */
  async findUserById(userId: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: { id: userId },
      select: [
        'id', 'username', 'email', 'phoneNumber', 'firstName', 'lastName',
        'dateOfBirth', 'status', 'isEmailVerified', 'isPhoneVerified', 'createdAt', 'updatedAt',
        'lastLoginAt', 'failedLoginAttempts', 'lockedUntil', 'referralCode'
      ]
    });
  }

  /**
   * Update user status (admin operation)
   */
  async updateUserStatus(
    userId: string, 
    status: UserStatus, 
    reason: string, 
    adminUserId?: string
  ): Promise<{ success: boolean; message: string; user?: Partial<User> }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    
    if (!user) {
      return { success: false, message: 'User not found' };
    }

    const previousStatus = user.status;
    
    // Update user status
    user.status = status;
    user.updatedAt = new Date();
    
    // If activating user, reset failed attempts
    if (status === UserStatus.ACTIVE) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    const updatedUser = await this.userRepo.save(user);

    // Create audit log
    await this.logAudit({
      action: AuditAction.USER_STATUS_UPDATED,
      userId: adminUserId,
      result: AuditResult.SUCCESS,
      details: {
        targetUserId: userId,
        previousStatus,
        newStatus: status,
        reason
      },
      resource: 'User'
    });

    const { hashedPassword, ...userDetails } = updatedUser;

    return {
      success: true,
      message: `User status updated to ${status}`,
      user: userDetails
    };
  }

  /**
   * Get user statistics
   */
  async getUserStatistics(): Promise<{
    total: number;
    active: number;
    pending: number;
    suspended: number;
    locked: number;
    recentRegistrations: number;
  }> {
    const [
      total,
      active,
      pending,
      suspended,
      locked
    ] = await Promise.all([
      this.userRepo.count(),
      this.userRepo.count({ where: { status: UserStatus.ACTIVE } }),
      this.userRepo.count({ where: { status: UserStatus.PENDING } }),
      this.userRepo.count({ where: { status: UserStatus.SUSPENDED } }),
      this.userRepo.count({ where: { status: UserStatus.LOCKED } })
    ]);

    // Users registered in the last 7 days
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const recentRegistrations = await this.userRepo
      .createQueryBuilder('user')
      .where('user.createdAt >= :weekAgo', { weekAgo })
      .getCount();

    return {
      total,
      active,
      pending,
      suspended,
      locked,
      recentRegistrations
    };
  }

  /**
   * Search users by username or email
   */
  async searchUsers(query: string): Promise<Partial<User>[]> {
    return this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.username',
        'user.email',
        'user.firstName',
        'user.lastName',
        'user.status',
        'user.isEmailVerified',
        'user.isPhoneVerified'
      ])
      .where('user.username LIKE :query OR user.email LIKE :query OR user.firstName LIKE :query OR user.lastName LIKE :query', {
        query: `%${query}%`
      })
      .limit(20)
      .getMany();
  }
}
import swaggerJsdoc from 'swagger-jsdoc';
import type { SwaggerDefinition } from 'swagger-jsdoc';

const swaggerDefinition: SwaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'User Registration API with OTP and MFA',
    version: '1.0.0',
    description: `
      A comprehensive Node.js API for user registration with OTP verification, multi-factor authentication, 
      role-based access control, and advanced security features including account lockout protection.
      
      ## Features
      - User registration with OTP verification
      - Multi-factor authentication (MFA)
      - JWT-based authentication with refresh tokens
      - Role-based access control (RBAC)
      - Account lockout protection with challenge-response
      - Password reset with OTP
      - Comprehensive audit logging
      - Rate limiting and security middleware
      
      ## Authentication
      Most endpoints require authentication using JWT tokens. Include the token in the Authorization header:
      \`Authorization: Bearer <your-jwt-token>\`
      
      ## Rate Limiting
      The API implements rate limiting to prevent abuse:
      - General endpoints: 100 requests per 15 minutes
      - Authentication endpoints: 5 requests per 15 minutes
      - OTP endpoints: 3 requests per 15 minutes
      - Critical operations: 10 requests per hour
    `,
    contact: {
      name: 'API Support',
      email: 'support@example.com',
    },
    license: {
      name: 'ISC',
      url: 'https://opensource.org/licenses/ISC',
    },
  },
  servers: [
    {
      url: 'http://localhost:3333/api',
      description: 'Development server',
    },
    {
      url: 'https://api.example.com/api',
      description: 'Production server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT Authorization header using the Bearer scheme',
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'refreshToken',
        description: 'Refresh token stored in HTTP-only cookie',
      },
    },
    schemas: {
      // User related schemas
      User: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User unique identifier',
          },
          username: {
            type: 'string',
            minLength: 3,
            maxLength: 30,
            description: 'User username',
          },
          email: {
            type: 'string',
            format: 'email',
            description: 'User email address',
          },
          status: {
            type: 'string',
            enum: ['PENDING', 'ACTIVE', 'SUSPENDED', 'LOCKED'],
            description: 'User account status',
          },
          roles: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/Role',
            },
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
          updatedAt: {
            type: 'string',
            format: 'date-time',
          },
          lastLogin: {
            type: 'string',
            format: 'date-time',
            nullable: true,
          },
          loginAttempts: {
            type: 'integer',
            minimum: 0,
          },
          isLocked: {
            type: 'boolean',
          },
        },
      },
      Role: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
          },
          name: {
            type: 'string',
          },
          description: {
            type: 'string',
          },
          permissions: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/Permission',
            },
          },
        },
      },
      Permission: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
          },
          name: {
            type: 'string',
          },
          description: {
            type: 'string',
          },
        },
      },
      Challenge: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
          },
          userId: {
            type: 'string',
            format: 'uuid',
          },
          type: {
            type: 'string',
            enum: ['ACCOUNT_UNLOCK', 'SECURITY_VERIFICATION'],
          },
          question: {
            type: 'string',
          },
          status: {
            type: 'string',
            enum: ['ACTIVE', 'COMPLETED', 'EXPIRED', 'FAILED'],
          },
          attempts: {
            type: 'integer',
            minimum: 0,
          },
          maxAttempts: {
            type: 'integer',
            minimum: 1,
          },
          expiresAt: {
            type: 'string',
            format: 'date-time',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      OTP: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
          },
          userId: {
            type: 'string',
            format: 'uuid',
          },
          type: {
            type: 'string',
            enum: ['REGISTRATION', 'LOGIN_MFA', 'PASSWORD_RESET'],
          },
          status: {
            type: 'string',
            enum: ['ACTIVE', 'USED', 'EXPIRED'],
          },
          attempts: {
            type: 'integer',
            minimum: 0,
          },
          expiresAt: {
            type: 'string',
            format: 'date-time',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      // Request/Response schemas
      RegisterRequest: {
        type: 'object',
        required: ['username', 'email', 'phoneNumber', 'password', 'dateOfBirth', 'preferredOTPChannel'],
        properties: {
          username: {
            type: 'string',
            minLength: 3,
            maxLength: 50,
            pattern: '^[a-zA-Z0-9]+$',
            description: 'Username (alphanumeric only)',
            example: 'johndoe123',
          },
          email: {
            type: 'string',
            format: 'email',
            maxLength: 100,
            description: 'Valid email address',
            example: 'john.doe@example.com',
          },
          phoneNumber: {
            type: 'string',
            pattern: '^\\+[1-9]\\d{1,14}$',
            description: 'Phone number in international format (E.164)',
            example: '+1234567890',
          },
          password: {
            type: 'string',
            minLength: 8,
            maxLength: 128,
            pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]+$',
            description: 'Strong password with uppercase, lowercase, number, and special character',
            example: 'SecurePassword123!',
          },
          dateOfBirth: {
            type: 'string',
            format: 'date',
            description: 'Date of birth (YYYY-MM-DD)',
            example: '1990-01-15',
          },
          firstName: {
            type: 'string',
            maxLength: 100,
            description: 'First name (optional)',
            example: 'John',
          },
          lastName: {
            type: 'string',
            maxLength: 100,
            description: 'Last name (optional)',
            example: 'Doe',
          },
          referralCode: {
            type: 'string',
            minLength: 3,
            maxLength: 50,
            pattern: '^[a-zA-Z0-9]+$',
            description: 'Referral code (optional, alphanumeric)',
            example: 'REF123',
          },
          preferredOTPChannel: {
            type: 'string',
            enum: ['email', 'sms', 'whatsapp', 'telegram'],
            description: 'Preferred channel for OTP delivery',
            example: 'email',
          },
        },
        example: {
          username: 'johndoe123',
          email: 'john.doe@example.com',
          phoneNumber: '+1234567890',
          password: 'SecurePassword123!',
          dateOfBirth: '1990-01-15',
          firstName: 'John',
          lastName: 'Doe',
          referralCode: 'REF123',
          preferredOTPChannel: 'email'
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['identifier', 'password'],
        properties: {
          identifier: {
            type: 'string',
            minLength: 3,
            maxLength: 100,
            description: 'Username, email, or phone number',
            example: 'johndoe123',
          },
          password: {
            type: 'string',
            description: 'User password',
            example: 'SecurePass123!',
          },
        },
      },
      VerifyOTPRequest: {
        type: 'object',
        required: ['otpId', 'code'],
        properties: {
          otpId: {
            type: 'string',
            format: 'uuid',
            description: 'OTP identifier returned from registration/login',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          code: {
            type: 'string',
            pattern: '^[0-9]{6}$',
            minLength: 6,
            maxLength: 6,
            description: '6-digit OTP code received via email/SMS',
            example: '123456',
          },
        },
        example: {
          otpId: '550e8400-e29b-41d4-a716-446655440000',
          code: '123456'
        },
      },
      ChangePasswordRequest: {
        type: 'object',
        required: ['currentPassword', 'newPassword'],
        properties: {
          currentPassword: {
            type: 'string',
            minLength: 8,
            description: 'Current password',
            example: 'OldPassword123!',
          },
          newPassword: {
            type: 'string',
            minLength: 8,
            pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]+$',
            description: 'New password with uppercase, lowercase, number, and special character',
            example: 'NewSecurePassword456!',
          },
        },
      },
      CreateChallengeRequest: {
        type: 'object',
        required: ['userId', 'type'],
        properties: {
          userId: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
            example: '550e8400-e29b-41d4-a716-446655440000',
          },
          type: {
            type: 'string',
            enum: ['account_unlock', 'security_verification', 'password_reset', 'suspicious_activity', 'multi_device_login'],
            description: 'Challenge type',
            example: 'account_unlock',
          },
          difficulty: {
            type: 'string',
            enum: ['easy', 'medium', 'hard', 'captcha'],
            description: 'Challenge difficulty (optional)',
            example: 'medium',
          },
          expiryMinutes: {
            type: 'integer',
            minimum: 5,
            maximum: 1440,
            description: 'Challenge expiry time in minutes (5-1440)',
            example: 30,
          },
          maxAttempts: {
            type: 'integer',
            minimum: 1,
            maximum: 10,
            description: 'Maximum number of attempts',
            example: 3,
          },
        },
      },
      VerifyChallengeRequest: {
        type: 'object',
        required: ['challengeCode', 'answer'],
        properties: {
          challengeCode: {
            type: 'string',
            description: 'Challenge code identifier',
            example: 'CHG-123456',
          },
          answer: {
            type: 'string',
            description: 'Challenge answer',
            example: 'correct-answer',
          },
        },
      },
      // Standard response schemas
      SuccessResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: true,
          },
          message: {
            type: 'string',
            example: 'Operation completed successfully',
          },
          data: {
            type: 'object',
            description: 'Response data (varies by endpoint)',
          },
          timestamp: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          message: {
            type: 'string',
            example: 'An error occurred',
          },
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
              },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                },
              },
            },
          },
          timestamp: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      ValidationErrorResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          message: {
            type: 'string',
            example: 'Validation failed',
          },
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
                example: 'VALIDATION_ERROR',
              },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    message: {
                      type: 'string',
                    },
                    path: {
                      type: 'array',
                      items: {
                        type: 'string',
                      },
                    },
                    type: {
                      type: 'string',
                    },
                    context: {
                      type: 'object',
                    },
                  },
                },
              },
            },
          },
          timestamp: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
    },
    responses: {
      UnauthorizedError: {
        description: 'Access token is missing or invalid',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              message: 'Unauthorized access',
              error: {
                code: 'UNAUTHORIZED',
              },
              timestamp: '2023-12-05T10:00:00.000Z',
            },
          },
        },
      },
      ForbiddenError: {
        description: 'Insufficient permissions',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              message: 'Insufficient permissions',
              error: {
                code: 'FORBIDDEN',
              },
              timestamp: '2023-12-05T10:00:00.000Z',
            },
          },
        },
      },
      NotFoundError: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              message: 'Resource not found',
              error: {
                code: 'NOT_FOUND',
              },
              timestamp: '2023-12-05T10:00:00.000Z',
            },
          },
        },
      },
      ValidationError: {
        description: 'Input validation failed',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ValidationErrorResponse',
            },
          },
        },
      },
      RateLimitError: {
        description: 'Rate limit exceeded',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              message: 'Too many requests. Please try again later.',
              error: {
                code: 'RATE_LIMIT_EXCEEDED',
              },
              timestamp: '2023-12-05T10:00:00.000Z',
            },
          },
        },
      },
    },
  },
  tags: [
    {
      name: 'Health',
      description: 'System health and status endpoints',
    },
    {
      name: 'Authentication',
      description: 'User authentication, registration, and session management',
    },
    {
      name: 'Users',
      description: 'User management operations (admin only)',
    },
    {
      name: 'Challenges',
      description: 'Challenge-response verification for account security',
    },
  ],
};

const options = {
  definition: swaggerDefinition,
  apis: [
    './src/routes/*.ts',
    './src/controllers/*.ts',
    './src/entities/*.ts',
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
export default swaggerSpec;
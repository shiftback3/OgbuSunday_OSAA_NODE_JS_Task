import Joi from 'joi';
import { OTPChannel } from '../entities/OTP.js';

// User registration validation
export const registrationSchema = Joi.object({
  username: Joi.string()
    .alphanum()
    .min(3)
    .max(50)
    .required()
    .messages({
      'string.alphanum': 'Username must contain only letters and numbers',
      'string.min': 'Username must be at least 3 characters long',
      'string.max': 'Username must be less than 50 characters',
      'any.required': 'Username is required'
    }),

  email: Joi.string()
    .email()
    .max(100)
    .required()
    .messages({
      'string.email': 'Please provide a valid email address',
      'string.max': 'Email must be less than 100 characters',
      'any.required': 'Email is required'
    }),

  phoneNumber: Joi.string()
    .pattern(/^\+[1-9]\d{1,14}$/)
    .required()
    .messages({
      'string.pattern.base': 'Phone number must be in international format (e.g., +1234567890)',
      'any.required': 'Phone number is required'
    }),

  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.max': 'Password must be less than 128 characters',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'Password is required'
    }),

  dateOfBirth: Joi.date()
    .max('now')
    .min('1900-01-01')
    .required()
    .messages({
      'date.max': 'Date of birth cannot be in the future',
      'date.min': 'Please provide a valid date of birth',
      'any.required': 'Date of birth is required'
    }),

  firstName: Joi.string()
    .max(100)
    .optional()
    .messages({
      'string.max': 'First name must be less than 100 characters'
    }),

  lastName: Joi.string()
    .max(100)
    .optional()
    .messages({
      'string.max': 'Last name must be less than 100 characters'
    }),

  referralCode: Joi.string()
    .alphanum()
    .min(3)
    .max(50)
    .optional()
    .messages({
      'string.alphanum': 'Referral code must contain only letters and numbers',
      'string.min': 'Referral code must be at least 3 characters long',
      'string.max': 'Referral code must be less than 50 characters'
    }),

  preferredOTPChannel: Joi.string()
    .valid(...Object.values(OTPChannel))
    .required()
    .messages({
      'any.only': 'Preferred OTP channel must be one of: telegram, whatsapp, sms, email',
      'any.required': 'Preferred OTP channel is required'
    })
});

// User login validation
export const loginSchema = Joi.object({
  identifier: Joi.string()
    .min(3)
    .max(100)
    .required()
    .messages({
      'string.min': 'Identifier must be at least 3 characters long',
      'string.max': 'Identifier must be less than 100 characters',
      'any.required': 'Username, email, or phone number is required'
    }),

  password: Joi.string()
    .min(1)
    .max(128)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.max': 'Password must be less than 128 characters',
      'any.required': 'Password is required'
    })
});

// OTP verification validation
export const otpVerificationSchema = Joi.object({
  otpId: Joi.string()
    .uuid()
    .required()
    .messages({
      'string.uuid': 'OTP ID must be a valid UUID',
      'any.required': 'OTP ID is required'
    }),

  code: Joi.string()
    .length(6)
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      'string.length': 'OTP code must be exactly 6 digits',
      'string.pattern.base': 'OTP code must contain only numbers',
      'any.required': 'OTP code is required'
    })
});

// Age validation helper
export const validateAge = (dateOfBirth: Date): { isValid: boolean; age?: number; error?: string } => {
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  if (age < 13) {
    return { isValid: false, error: 'You must be at least 13 years old to register' };
  }
  
  if (age > 120) {
    return { isValid: false, error: 'Please provide a valid date of birth' };
  }
  
  return { isValid: true, age };
};

// Change password validation
export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string()
    .min(8)
    .max(128)
    .required()
    .messages({
      'string.min': 'Current password must be at least 8 characters long',
      'string.max': 'Current password must be less than 128 characters',
      'any.required': 'Current password is required'
    }),

  newPassword: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .required()
    .messages({
      'string.min': 'New password must be at least 8 characters long',
      'string.max': 'New password must be less than 128 characters',
      'string.pattern.base': 'New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'New password is required'
    })
});

// Password reset request validation
export const passwordResetRequestSchema = Joi.object({
  identifier: Joi.string()
    .min(3)
    .max(100)
    .required()
    .messages({
      'string.min': 'Identifier must be at least 3 characters long',
      'string.max': 'Identifier must be less than 100 characters',
      'any.required': 'Username, email, or phone number is required'
    })
});

// Password reset validation
export const passwordResetSchema = Joi.object({
  otpId: Joi.string()
    .uuid()
    .required()
    .messages({
      'string.uuid': 'OTP ID must be a valid UUID',
      'any.required': 'OTP ID is required'
    }),

  code: Joi.string()
    .length(6)
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      'string.length': 'OTP code must be exactly 6 digits',
      'string.pattern.base': 'OTP code must contain only numbers',
      'any.required': 'OTP code is required'
    }),

  newPassword: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .required()
    .messages({
      'string.min': 'New password must be at least 8 characters long',
      'string.max': 'New password must be less than 128 characters',
      'string.pattern.base': 'New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'New password is required'
    })
});

// Validation middleware factory
export const validate = (schema: Joi.ObjectSchema) => {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req.body, { 
      abortEarly: false,
      stripUnknown: true 
    });
    
    if (error) {
      const errors = error.details.map(detail => detail.message);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors
      });
    }
    
    // Additional age validation for registration
    if (schema === registrationSchema && value.dateOfBirth) {
      const ageValidation = validateAge(value.dateOfBirth);
      if (!ageValidation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: [ageValidation.error]
        });
      }
    }
    
    req.validatedBody = value;
    next();
  };
};

// JWT token management schemas
export const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required()
});

export const logoutSchema = Joi.object({
  refreshToken: Joi.string().optional(),
  allDevices: Joi.boolean().default(false)
});

export const revokeTokenSchema = Joi.object({
  token: Joi.string().required(),
  reason: Joi.string().max(255).optional()
});

// Challenge validation schemas
export const createChallengeSchema = Joi.object({
  userId: Joi.string().uuid().required(),
  type: Joi.string().valid('account_unlock', 'security_verification', 'password_reset', 'suspicious_activity', 'multi_device_login').required(),
  difficulty: Joi.string().valid('easy', 'medium', 'hard', 'captcha').optional(),
  expiryMinutes: Joi.number().integer().min(5).max(1440).optional(), // 5 minutes to 24 hours
  maxAttempts: Joi.number().integer().min(1).max(10).optional()
});

export const verifyChallengeSchema = Joi.object({
  challengeCode: Joi.string().required(),
  answer: Joi.string().required()
});

export const triggerLockoutSchema = Joi.object({
  userId: Joi.string().uuid().required(),
  reason: Joi.string().max(255).optional()
});

export const demonstrateLockoutSchema = Joi.object({
  username: Joi.string().required(),
  attempts: Joi.number().integer().min(3).max(10).default(5)
});
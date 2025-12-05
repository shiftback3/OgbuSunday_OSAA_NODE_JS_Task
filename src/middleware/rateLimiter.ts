import rateLimit from 'express-rate-limit';
import type { Request, Response } from 'express';

// Rate limiting configurations
export const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 registration attempts per hour per IP
  message: {
    success: false,
    message: 'Too many registration attempts. Please try again later.',
    retryAfter: '1 hour'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Use default IP key generator to handle IPv6 properly
  // keyGenerator: (req: Request) => `registration:${req.ip}:${req.get('User-Agent')}`
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 login attempts per 15 minutes per IP
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Use default IP key generator to handle IPv6 properly
  // keyGenerator: (req: Request) => `login:${req.ip}:${req.body?.identifier || 'unknown'}`
});

export const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 3, // 3 OTP verification attempts per 5 minutes
  message: {
    success: false,
    message: 'Too many OTP verification attempts. Please try again later.',
    retryAfter: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Use default IP key generator to handle IPv6 properly
  // keyGenerator: (req: Request) => `otp:${req.ip}:${req.body?.otpId || 'unknown'}`
});

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per 15 minutes per IP
  message: {
    success: false,
    message: 'Too many requests. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Custom rate limiter for sensitive operations
export const strictLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 attempts per hour
  message: {
    success: false,
    message: 'Rate limit exceeded for sensitive operation. Please try again later.',
    retryAfter: '1 hour'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Default rate limiter - alias for general limiter
export const rateLimiter = generalLimiter;
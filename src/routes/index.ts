import { Router } from 'express';
import { DataSource } from 'typeorm';
import { createAuthRoutes } from './auth.routes.js';
import { createHealthRoutes } from './health.routes.js';
import { createUserRoutes } from './user.routes.js';
import { createChallengeRoutes } from './challenge.routes.js';

export default function createRoutes(dataSource: DataSource): Router {
  const router = Router();

  // Health check routes
  router.use('/health', createHealthRoutes(dataSource));

  // Authentication routes
  router.use('/auth', createAuthRoutes(dataSource));

  // User management routes (admin)
  router.use('/users', createUserRoutes(dataSource));

  // Challenge-response verification routes
  router.use('/challenges', createChallengeRoutes(dataSource));

  // API documentation endpoint
  router.get('/', (req, res) => {
    res.json({
      message: 'User Registration API with OTP and MFA',
      version: '1.0.0',
      endpoints: {
        health: {
          'GET /health': 'Basic health check',
          'GET /health/status': 'Detailed system status'
        },
        authentication: {
          'POST /auth/register': 'User registration with OTP',
          'POST /auth/login': 'User login with MFA support',
          'POST /auth/verify-otp': 'Verify OTP for registration or MFA',
          'POST /auth/resend-otp': 'Resend OTP',
          'GET /auth/status/:userId': 'Get user account status',
          'POST /auth/logout': 'User logout',
          'PUT /auth/change-password/:userId': 'Change user password',
          'POST /auth/request-password-reset': 'Request password reset',
          'POST /auth/reset-password': 'Reset password with token'
        },
        users: {
          'GET /users': 'Get users with pagination (Admin)',
          'GET /users/stats': 'Get user statistics (Admin)',
          'GET /users/search': 'Search users (Admin)',
          'GET /users/:userId': 'Get user details (Admin)',
          'PUT /users/:userId/status': 'Update user status (Admin)'
        },
        challenges: {
          'POST /challenges/create': 'Create challenge for user (Admin)',
          'POST /challenges/verify': 'Verify challenge response (Public)',
          'POST /challenges/trigger-lockout': 'Trigger account lockout with challenge (Admin)',
          'POST /challenges/demonstrate-lockout': 'Demonstrate lockout scenario (Public)',
          'GET /challenges/user/:userId': 'Get user challenges (Private/Admin)',
          'GET /challenges/stats': 'Get challenge statistics (Admin)'
        }
      },
      documentation: 'See individual route files for detailed schemas and validation rules'
    });
  });

  return router;
}
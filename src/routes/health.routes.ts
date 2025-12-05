import { Router } from 'express';
import { DataSource } from 'typeorm';
import { BaseController } from '../controllers/base.controller.js';

export class HealthController extends BaseController {
  constructor(dataSource: DataSource) {
    super(dataSource);
  }

  /**
   * System health check
   */
  healthCheck = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const healthData = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      version: process.env.npm_package_version || '1.0.0',
      database: 'connected' // In real implementation, check database connectivity
    };

    this.logAction('HEALTH_CHECK', undefined, {
      ipAddress: req.ip
    });

    this.successResponse(res, healthData, 'System is healthy');
  });

  /**
   * Detailed system status
   */
  status = this.asyncHandler(async (req: any, res: any): Promise<void> => {
    const statusData = {
      server: {
        status: 'running',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        environment: process.env.NODE_ENV || 'development'
      },
      database: {
        status: 'connected',
        // Add actual database health checks here
      },
      services: {
        authentication: 'active',
        otp: 'active',
        audit: 'active'
      },
      timestamp: new Date().toISOString()
    };

    this.successResponse(res, statusData, 'System status retrieved');
  });
}

export function createHealthRoutes(dataSource: DataSource): Router {
  const router = Router();
  const healthController = new HealthController(dataSource);

  /**
   * @swagger
   * /health:
   *   get:
   *     summary: Basic health check
   *     description: Returns basic system health information
   *     tags: [Health]
   *     responses:
   *       200:
   *         description: System is healthy
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         status:
   *                           type: string
   *                           example: "ok"
   *                         timestamp:
   *                           type: string
   *                           format: date-time
   *                         uptime:
   *                           type: number
   *                           description: Server uptime in seconds
   *                         environment:
   *                           type: string
   *                           example: "development"
   *                         version:
   *                           type: string
   *                           example: "1.0.0"
   *                         database:
   *                           type: string
   *                           example: "connected"
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/', healthController.healthCheck);

  /**
   * @swagger
   * /health/status:
   *   get:
   *     summary: Detailed system status
   *     description: Returns comprehensive system status including server, database, and services information
   *     tags: [Health]
   *     responses:
   *       200:
   *         description: System status retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         server:
   *                           type: object
   *                           properties:
   *                             status:
   *                               type: string
   *                               example: "running"
   *                             uptime:
   *                               type: number
   *                             memory:
   *                               type: object
   *                               properties:
   *                                 rss:
   *                                   type: number
   *                                 heapTotal:
   *                                   type: number
   *                                 heapUsed:
   *                                   type: number
   *                                 external:
   *                                   type: number
   *                             environment:
   *                               type: string
   *                         database:
   *                           type: object
   *                           properties:
   *                             status:
   *                               type: string
   *                               example: "connected"
   *                         services:
   *                           type: object
   *                           properties:
   *                             authentication:
   *                               type: string
   *                               example: "active"
   *                             otp:
   *                               type: string
   *                               example: "active"
   *                             audit:
   *                               type: string
   *                               example: "active"
   *                         timestamp:
   *                           type: string
   *                           format: date-time
   *       500:
   *         description: Server error
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get('/status', healthController.status);

  return router;
}
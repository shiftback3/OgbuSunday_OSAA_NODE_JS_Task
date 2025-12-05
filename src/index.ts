// src/index.ts
import express from 'express';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import "reflect-metadata";
import { getDatabaseConfig } from './config/database.config.js';
import path from 'path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import createRoutes from './routes/index.js';
import { RoleService } from './services/role.service.js';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { generalLimiter } from './middleware/rateLimiter.js';
import { requestLogger, securityHeaders, extractIP, errorHandler } from './middleware/logger.js';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.config.js';


import type { Request, Response } from 'express';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

config();

const app = express();
const port = process.env.PORT || 3333;

// Configure Winston logger
const appLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new DailyRotateFile({
      filename: 'logs/application-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '14d'
    })
  ],
  exceptionHandlers: [
    new DailyRotateFile({
      filename: 'logs/exceptions-%DATE%.log',
      datePattern: 'YYYY-MM-DD'
    })
  ]
});

// Make logger available globally
(global as any).logger = appLogger;

// Log uncaught exceptions and promise rejections
process.on('uncaughtException', (error) => {
  appLogger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason: any, promise: any) => {
  appLogger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Database connection
const dataSource = new DataSource(getDatabaseConfig());
app.set('views', path.join(__dirname, '../src/views'));

// Apply middleware
app.use(extractIP);
app.use(securityHeaders);
app.use(requestLogger);
app.use(generalLimiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
  optionsSuccessStatus: 200
}));
app.use(cookieParser());

// Swagger UI setup
const swaggerUiOptions = {
  explorer: true,
  swaggerOptions: {
    docExpansion: 'none',
    filter: true,
    showRequestDuration: true,
    tryItOutEnabled: true,
    requestInterceptor: (req: any) => {
      // Add any default headers or modify requests here
      return req;
    },
  },
  customCss: `
    .swagger-ui .topbar { display: none }
    .swagger-ui .info .title { color: #3b82f6 }
    .swagger-ui .scheme-container { background: #f8fafc; padding: 20px; border-radius: 8px; }
  `,
  customSiteTitle: 'User Registration API Documentation',
};

// Swagger documentation routes
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, swaggerUiOptions));
app.get('/api/docs.json', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// API documentation redirect
app.get('/', (req: Request, res: Response) => {
  res.redirect('/api/docs');
});

dataSource.initialize().then(async () => {
  appLogger.info('Database connected');

  // Initialize roles and permissions
  const roleService = new RoleService(dataSource);
  try {
    await roleService.initializeDefaultRolesAndPermissions();
    appLogger.info('Default roles and permissions initialized');
  } catch (error) {
    appLogger.warn('Failed to initialize roles and permissions:', error);
  }

  // Initialize routes after database connection
  app.use('/api', createRoutes(dataSource));
  
  // Error handling middleware (should be last)
  app.use(errorHandler);

  app.listen(port, () => {
    appLogger.info(`API server running on port ${port} with nodemon`);
  });
}).catch((error: any) => {
  appLogger.error('Database connection failed', error);
  process.exit(1);
});

// Export the logger for use in other files
export { appLogger as logger };

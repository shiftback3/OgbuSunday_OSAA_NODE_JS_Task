import type { Request, Response, NextFunction } from 'express';
import { DataSource } from 'typeorm';

export abstract class BaseController {
  protected dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
  }

  /**
   * Standard success response format
   */
  protected successResponse(res: Response, data: any, message: string = 'Success', statusCode: number = 200): void {
    res.status(statusCode).json({
      success: true,
      message,
      data,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Standard error response format
   */
  protected errorResponse(res: Response, message: string, statusCode: number = 400, errors?: string[]): void {
    const response: any = {
      success: false,
      message,
      timestamp: new Date().toISOString()
    };

    if (errors && errors.length > 0) {
      response.errors = errors;
    }

    res.status(statusCode).json(response);
  }

  /**
   * Extract client information from request
   */
  protected getClientInfo(req: Request): { ipAddress?: string; userAgent?: string } {
    return {
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    };
  }

  /**
   * Async error handler wrapper
   */
  protected asyncHandler = (fn: Function) => {
    return (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };
  };

  /**
   * Validate required fields
   */
  protected validateRequiredFields(data: any, requiredFields: string[]): string[] {
    const errors: string[] = [];
    
    for (const field of requiredFields) {
      if (!data[field]) {
        errors.push(`${field} is required`);
      }
    }
    
    return errors;
  }

  /**
   * Log controller action
   */
  protected logAction(action: string, userId?: string, additional?: any): void {
    const logData = {
      action,
      userId,
      timestamp: new Date().toISOString(),
      ...additional
    };
    
    console.log(`[${this.constructor.name}]`, JSON.stringify(logData));
  }
}
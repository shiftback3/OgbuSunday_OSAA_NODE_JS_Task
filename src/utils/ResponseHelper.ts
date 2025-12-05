import type { Response } from 'express';

class ResponseHelper {
    // Success response
    static sendSuccess(res: Response, data: any = null, message: string = 'Success', statusCode: number = 200): Response {
        return res.status(statusCode).json({
            success: true,
            message,
            data,
        });
    }

    // Error response
    static sendError(res: Response, error: string = 'An error occurred', statusCode: number = 500): Response {
        return res.status(statusCode).json({
            success: false,
            message: error,
        });
    }

    // Validation Error response
    static sendValidationError(res: Response, errors: any, message: string = 'Validation error', statusCode: number = 400): Response {
        return res.status(statusCode).json({
            success: false,
            message,
            errors,
        });
    }
}

export default ResponseHelper;

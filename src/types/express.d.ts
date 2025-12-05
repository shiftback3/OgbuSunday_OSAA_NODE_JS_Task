import { Request } from 'express';
declare module 'express' {
    interface Request {
        user?: any; // Adjust the type as needed
    }
}
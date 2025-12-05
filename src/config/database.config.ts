import type { DataSourceOptions } from 'typeorm';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function getDatabaseConfig(): DataSourceOptions {
  return {
    type: 'sqlite',
    database: path.join(__dirname, '../../database/app.sqlite'),
    synchronize: process.env.NODE_ENV !== 'production', // Auto-sync in development
    logging: process.env.NODE_ENV === 'development',
    entities: [
      path.join(__dirname, '../entities/**/*.{ts,js}')
    ],
    migrations: [
      path.join(__dirname, '../migrations/**/*.{ts,js}')
    ],
    subscribers: [
      path.join(__dirname, '../subscribers/**/*.{ts,js}')
    ]
  };
}
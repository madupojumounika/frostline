import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/frostline',
  jwtSecret: process.env.JWT_SECRET || 'frostline_dev_only_secret_change_in_prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  storageProvider: process.env.STORAGE_PROVIDER || 'local',
  notificationProvider: process.env.NOTIFICATION_PROVIDER || 'local',
  eventBusProvider: process.env.EVENT_BUS_PROVIDER || 'local',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 5,
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  criticalEscalationMinutes: Number(process.env.CRITICAL_ESCALATION_MINUTES) || 30,
};

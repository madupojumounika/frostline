import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { env } from '../../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.resolve(__dirname, '../../../', env.uploadDir);

class LocalStorageProvider {
  async uploadFile({ buffer, originalName, mimeType, folder = 'attachments' }) {
    const targetDir = path.join(uploadsRoot, folder);
    await fs.mkdir(targetDir, { recursive: true });

    const ext = path.extname(originalName || '').toLowerCase() || '.png';
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const fullPath = path.join(targetDir, fileName);

    await fs.writeFile(fullPath, buffer);

    return {
      provider: 'local',
      key: `${folder}/${fileName}`,
      url: `/uploads/${folder}/${fileName}`,
      mimeType,
      size: buffer.length,
    };
  }

  async deleteFile(key) {
    if (!key) return;
    const fullPath = path.join(uploadsRoot, key);
    try {
      await fs.unlink(fullPath);
    } catch {
    }
  }
}

class UnconfiguredAwsS3Provider {
  async uploadFile() {
    throw new Error(
      'STORAGE_PROVIDER=s3 selected, but AWS S3 adapter is not yet wired. Implement S3StorageProvider in storageService.js.'
    );
  }
  async deleteFile() {
    throw new Error('AWS S3 adapter not configured.');
  }
}

function createStorageProvider() {
  if (env.storageProvider === 's3') {
    return new UnconfiguredAwsS3Provider();
  }
  return new LocalStorageProvider();
}

export const storageService = createStorageProvider();

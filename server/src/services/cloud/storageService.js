import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { env } from '../../config/env.js';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.resolve(__dirname, '../../../', env.uploadDir);

class LocalStorageProvider {
  async uploadFile({ buffer, originalName, mimeType, folder = 'attachments' }) {
    validateImageSignature(buffer, mimeType);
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

  async getReadUrl(key) {
    if (!key) return null;
    return `/uploads/${key}`;
  }
}

export function validateImageSignature(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    throw new Error('Upload is not a valid image file.');
  }
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const png =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a;
  const webp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  const matches =
    (mimeType === 'image/jpeg' && jpeg) ||
    (mimeType === 'image/png' && png) ||
    (mimeType === 'image/webp' && webp);
  if (!matches) {
    throw new Error('Upload content does not match the declared image type.');
  }
}

class AwsS3StorageProvider {
  constructor() {
    if (!env.s3BucketName) {
      throw new Error('S3_BUCKET_NAME is required when STORAGE_PROVIDER=s3.');
    }
    this.bucket = env.s3BucketName;
    this.client = new S3Client({ region: env.awsRegion || undefined });
  }

  async uploadFile({ buffer, originalName, mimeType, folder = 'attachments' }) {
    validateImageSignature(buffer, mimeType);
    const extension =
      mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
    const key = `${folder}/${crypto.randomBytes(16).toString('hex')}.${extension}`;

    try {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        ServerSideEncryption: 'AES256',
      }));
      return {
        provider: 's3',
        key,
        url: null,
        mimeType,
        size: buffer.length,
      };
    } catch (error) {
      console.error('[Frostline] S3 upload failed', {
        errorCategory: error?.name || 'unknown',
        folder,
      });
      throw error;
    }
  }

  async deleteFile(key) {
    if (!key) return;
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    }));
  }

  async getReadUrl(key, expiresIn = 300) {
    if (!key) return null;
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseContentDisposition: 'inline' }),
      { expiresIn }
    );
  }
}

function createStorageProvider() {
  if (env.awsUseS3) {
    return new AwsS3StorageProvider();
  }
  return new LocalStorageProvider();
}

export const storageService = createStorageProvider();

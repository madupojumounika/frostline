import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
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

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function resolveSafeUploadPath(key) {
  if (!key || typeof key !== 'string') {
    throw new ApiError(400, 'Invalid attachment storage key.');
  }
  const normalized = path.normalize(key).replace(/^[/\\]+/, '');
  const fullPath = path.resolve(uploadsRoot, normalized);
  const relative = path.relative(uploadsRoot, fullPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new ApiError(400, 'Invalid attachment storage key.');
  }
  return fullPath;
}

class LocalStorageProvider {
  constructor() {
    this.providerName = 'local';
  }

  async uploadFile({ buffer, originalName, mimeType, folder = 'attachments' }) {
    validateImageSignature(buffer, mimeType);
    const ext =
      mimeType === 'image/jpeg'
        ? '.jpg'
        : mimeType === 'image/png'
          ? '.png'
          : '.webp';
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const key = `${folder}/${fileName}`;
    const fullPath = resolveSafeUploadPath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });

    await fs.writeFile(fullPath, buffer);

    return {
      provider: 'local',
      key,
      url: null,
      mimeType,
      size: buffer.length,
    };
  }

  async readFile(key, declaredMimeType = null) {
    const fullPath = resolveSafeUploadPath(key);
    let buffer;
    try {
      buffer = await fs.readFile(fullPath);
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new ApiError(404, 'Attachment file not found.');
      }
      throw error;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const mimeType = MIME_BY_EXT[ext] || declaredMimeType || 'application/octet-stream';
    if (!MIME_BY_EXT[ext] && !Object.values(MIME_BY_EXT).includes(mimeType)) {
      throw new ApiError(400, 'Unsupported attachment file type.');
    }

    return { buffer, mimeType };
  }

  async deleteFile(key) {
    if (!key) return;
    const fullPath = resolveSafeUploadPath(key);
    try {
      await fs.unlink(fullPath);
    } catch {
    }
  }

  async getReadUrl(key, options = {}) {
    if (!key) return null;
    const requestId = typeof options === 'object' ? options?.requestId : null;
    if (!requestId) return null;
    return `/api/requests/${requestId}/attachment?download=1`;
  }
}

export function validateImageSignature(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    throw new ApiError(400, 'Upload is not a valid image file.');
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
    throw new ApiError(400, 'Upload content does not match the declared image type.');
  }
}

class AwsS3StorageProvider {
  constructor() {
    if (!env.s3BucketName) {
      throw new Error('S3_BUCKET_NAME is required when STORAGE_PROVIDER=s3.');
    }
    this.providerName = 's3';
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

  async getReadUrl(key, options = 300) {
    if (!key) return null;
    const expiresIn = typeof options === 'number' ? options : options?.expiresIn ?? 300;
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

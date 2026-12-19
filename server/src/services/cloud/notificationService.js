import { Notification } from '../../models/Notification.js';
import { env } from '../../config/env.js';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import crypto from 'crypto';

export function resolveSnsDeliveryMode({ testMode, topicArn }) {
  if (!topicArn) return 'missing_topic';
  return testMode ? 'test_mode' : 'enabled';
}

let socketEmitter = null;

export function registerNotificationEmitter(emitterFn) {
  socketEmitter = emitterFn;
}

class LocalNotificationProvider {
  async send({ userId, title, message, type = 'info', relatedRequestId = null, metadata = {} }) {
    if (!userId) return null;

    const notification = await Notification.create({
      userId,
      title,
      message,
      type,
      relatedRequestId,
      channel: 'in_app',
      metadata,
    });

    if (socketEmitter) {
      socketEmitter(`user:${userId.toString()}`, 'notification:new', {
        notification: notification.toObject(),
      });
    }

    return notification;
  }

  async sendMany(userIds = [], payload) {
    const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => id.toString()))];
    return Promise.all(uniqueIds.map((userId) => this.send({ userId, ...payload })));
  }
}

class AwsSnsNotificationProvider extends LocalNotificationProvider {
  constructor() {
    super();
    if (!env.snsTopicArn) {
      throw new Error('SNS_TOPIC_ARN is required when NOTIFICATION_PROVIDER=sns.');
    }
    this.client = new SNSClient({ region: env.awsRegion || undefined });
  }

  async send(params) {
    const record = await super.send(params);
    if (!env.snsTopicArn) return record;

    const requestId = params.relatedRequestId?.toString?.() || '';
    const duplicateKey = crypto
      .createHash('sha256')
      .update(`${params.type || 'status'}:${requestId}:${params.title || ''}`)
      .digest('hex');

    if (env.snsTestMode) {
      record.deliveryStatus = 'test_mode';
      record.channel = 'sns';
      record.deliveryError = '';
      record.metadata = {
        ...(record.metadata || {}),
        snsDuplicateKey: duplicateKey,
        snsTestMode: true,
      };
      await record.save();
      return record;
    }

    try {
      await this.client.send(new PublishCommand({
        TopicArn: env.snsTopicArn,
        Subject: 'Frostline status update',
        Message: JSON.stringify({
          notificationType: params.type || 'status',
          requestId,
          status: params.title,
          duplicateKey,
        }),
      }));
      record.deliveryStatus = 'delivered';
      record.deliveryError = '';
      record.channel = 'sns';
      record.metadata = {
        ...(record.metadata || {}),
        snsDuplicateKey: duplicateKey,
      };
      await record.save();
    } catch (error) {
      record.deliveryStatus = 'failed';
      record.deliveryError = error?.name || 'SNS publish failed';
      record.channel = 'sns';
      record.metadata = {
        ...(record.metadata || {}),
        snsDuplicateKey: duplicateKey,
      };
      await record.save();
      console.error('[Frostline] SNS publish failed', {
        errorCategory: error?.name || 'unknown',
      });
    }
    return record;
  }
}

function createNotificationProvider() {
  if (env.notificationProvider === 'sns') {
    return new AwsSnsNotificationProvider();
  }
  return new LocalNotificationProvider();
}

export const notificationService = createNotificationProvider();

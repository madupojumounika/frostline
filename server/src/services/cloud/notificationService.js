import { Notification } from '../../models/Notification.js';
import { env } from '../../config/env.js';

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

class FutureAwsSnsNotificationProvider extends LocalNotificationProvider {
  async send(params) {
    const record = await super.send(params);
    return record;
  }
}

function createNotificationProvider() {
  if (env.notificationProvider === 'sns') {
    return new FutureAwsSnsNotificationProvider();
  }
  return new LocalNotificationProvider();
}

export const notificationService = createNotificationProvider();

import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['info', 'match', 'assignment', 'status_update', 'escalation', 'inventory', 'system'],
      default: 'info',
    },
    relatedRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      default: null,
    },
    channel: {
      type: String,
      enum: ['in_app', 'sns', 'email', 'sms', 'sms_pending', 'email_pending'],
      default: 'in_app',
    },
    deliveryStatus: {
      type: String,
      enum: ['not_requested', 'pending', 'delivered', 'test_mode', 'failed'],
      default: 'not_requested',
      index: true,
    },
    deliveryError: {
      type: String,
      default: '',
      maxlength: 500,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);

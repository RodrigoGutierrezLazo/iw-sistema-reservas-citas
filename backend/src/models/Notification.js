import crypto from 'node:crypto';
import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    uuid: {
      type: String,
      default: () => crypto.randomUUID(),
      required: true,
    },
    tenantId: {
      type: String,
      required: true,
      index: true,
    },
    recipientUserUuid: {
      type: String,
      required: true,
    },
    appointmentUuid: {
      type: String,
      default: null,
    },
    eventType: {
      type: String,
      enum: ['created', 'confirmed', 'rescheduled', 'cancelled', 'completed', 'no_show'],
      required: true,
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
    read: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

notificationSchema.index({ tenantId: 1, uuid: 1 }, { unique: true });
notificationSchema.index({ tenantId: 1, recipientUserUuid: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);

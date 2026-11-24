import crypto from 'node:crypto';
import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

clientSchema.index({ tenantId: 1, uuid: 1 }, { unique: true });
clientSchema.index({ tenantId: 1, name: 1 });
clientSchema.index({ tenantId: 1, email: 1 });

export const Client = mongoose.model('Client', clientSchema);

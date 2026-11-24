import crypto from 'node:crypto';
import mongoose from 'mongoose';

const organizationSchema = new mongoose.Schema(
  {
    uuid: {
      type: String,
      default: () => crypto.randomUUID(),
      required: true,
      unique: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    industry: {
      type: String,
      required: true,
      trim: true,
    },
    timezone: {
      type: String,
      default: 'America/Lima',
      required: true,
    },
    currency: {
      type: String,
      default: 'PEN',
      uppercase: true,
      required: true,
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

export const Organization = mongoose.model('Organization', organizationSchema);

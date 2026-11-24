import crypto from 'node:crypto';
import mongoose from 'mongoose';

const rolePolicySchema = new mongoose.Schema(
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
    role: {
      type: String,
      enum: ['admin', 'recepcionista', 'profesional', 'cliente'],
      required: true,
    },
    permissions: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

rolePolicySchema.index({ tenantId: 1, role: 1 }, { unique: true });
rolePolicySchema.index({ tenantId: 1, uuid: 1 }, { unique: true });

export const RolePolicy = mongoose.model('RolePolicy', rolePolicySchema);

import crypto from 'node:crypto';
import mongoose from 'mongoose';

export const APPOINTMENT_STATUSES = [
  'programada',
  'confirmada',
  'completada',
  'cancelada',
  'no_asistio',
];

export const PENDING_APPOINTMENT_STATUSES = ['programada', 'confirmada'];

const appointmentSchema = new mongoose.Schema(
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
    clientUuid: {
      type: String,
      required: true,
    },
    professionalUuid: {
      type: String,
      required: true,
    },
    serviceUuid: {
      type: String,
      required: true,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    agreedDurationMinutes: {
      type: Number,
      required: true,
      min: 5,
    },
    agreedPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'PEN',
      required: true,
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'programada',
      required: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    cancelReason: {
      type: String,
      default: '',
      trim: true,
    },
    idempotencyKey: {
      type: String,
      default: undefined,
    },
    idempotencyFingerprint: String,
    createdByUuid: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

appointmentSchema.index({ tenantId: 1, uuid: 1 }, { unique: true });
appointmentSchema.index({ tenantId: 1, professionalUuid: 1, startAt: 1, endAt: 1 });
appointmentSchema.index({ tenantId: 1, startAt: 1, status: 1 });
appointmentSchema.index({ tenantId: 1, clientUuid: 1, startAt: -1 });
appointmentSchema.index({ tenantId: 1, serviceUuid: 1, status: 1 });
appointmentSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);

export const Appointment = mongoose.model('Appointment', appointmentSchema);

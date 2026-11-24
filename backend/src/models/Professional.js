import crypto from 'node:crypto';
import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      min: 1,
      max: 7,
      required: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false },
);

const absenceSchema = new mongoose.Schema(
  {
    uuid: {
      type: String,
      default: () => crypto.randomUUID(),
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
    reason: {
      type: String,
      default: 'Ausencia programada',
      trim: true,
    },
  },
  { _id: false },
);

const professionalSchema = new mongoose.Schema(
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
    specialty: {
      type: String,
      default: 'Atención General',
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
    active: {
      type: Boolean,
      default: true,
    },
    schedules: {
      type: [scheduleSchema],
      default: () => [
        { dayOfWeek: 1, startTime: '09:00', endTime: '18:00', enabled: true },
        { dayOfWeek: 2, startTime: '09:00', endTime: '18:00', enabled: true },
        { dayOfWeek: 3, startTime: '09:00', endTime: '18:00', enabled: true },
        { dayOfWeek: 4, startTime: '09:00', endTime: '18:00', enabled: true },
        { dayOfWeek: 5, startTime: '09:00', endTime: '18:00', enabled: true },
        { dayOfWeek: 6, startTime: '09:00', endTime: '13:00', enabled: true },
        { dayOfWeek: 7, startTime: '09:00', endTime: '13:00', enabled: false },
      ],
    },
    absences: {
      type: [absenceSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

professionalSchema.index({ tenantId: 1, uuid: 1 }, { unique: true });
professionalSchema.index({ tenantId: 1, active: 1, name: 1 });

export const Professional = mongoose.model('Professional', professionalSchema);

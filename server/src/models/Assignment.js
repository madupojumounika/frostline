import mongoose from 'mongoose';
import { ASSIGNMENT_STATUSES } from '../config/constants.js';

const assignmentSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      required: true,
      index: true,
    },
    volunteerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VolunteerProfile',
      required: true,
      index: true,
    },
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceCenter',
      default: null,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    reservedCapacity: {
      beds: { type: Number, default: 0, min: 0 },
      blankets: { type: Number, default: 0, min: 0 },
      clothing: { type: Number, default: 0, min: 0 },
      foodPacks: { type: Number, default: 0, min: 0 },
      waterUnits: { type: Number, default: 0, min: 0 },
      heatingUnits: { type: Number, default: 0, min: 0 },
      medicalKits: { type: Number, default: 0, min: 0 },
    },
    declineReason: {
      type: String,
      default: '',
    },
    progressNotes: {
      type: String,
      default: '',
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

assignmentSchema.index({ volunteerId: 1, status: 1 });
assignmentSchema.index({ requestId: 1, createdAt: -1 });

export const Assignment = mongoose.model('Assignment', assignmentSchema);

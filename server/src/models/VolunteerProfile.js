import mongoose from 'mongoose';
import { VOLUNTEER_STATUSES } from '../config/constants.js';

const volunteerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    availabilityStatus: {
      type: String,
      enum: VOLUNTEER_STATUSES,
      default: 'available',
      index: true,
    },
    activeAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      default: null,
    },
    skills: {
      type: [String],
      default: ['Winter Transport', 'Supply Delivery'],
    },
    vehicleType: {
      type: String,
      enum: ['none', 'sedan', 'awd_suv', 'van', 'truck'],
      default: 'awd_suv',
    },
    maxDistanceKm: {
      type: Number,
      default: 20,
      min: 1,
      max: 150,
    },
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: [-93.265, 44.9778],
      },
    },
    city: {
      type: String,
      trim: true,
      default: 'Minneapolis',
      index: true,
    },
    region: {
      type: String,
      trim: true,
      default: 'Metro North',
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    completedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    declinedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isVerifiedVolunteer: {
      type: Boolean,
      default: true,
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

volunteerProfileSchema.index({ currentLocation: '2dsphere' });
volunteerProfileSchema.index({ availabilityStatus: 1, region: 1 });

export const VolunteerProfile = mongoose.model('VolunteerProfile', volunteerProfileSchema);

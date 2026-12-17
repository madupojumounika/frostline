import mongoose from 'mongoose';
import { OPERATING_STATUSES, VERIFICATION_STATUSES } from '../config/constants.js';

const resourceCenterSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    centerType: {
      type: String,
      enum: ['warming_center', 'overnight_shelter', 'supply_hub', 'medical_post', 'community_hall'],
      default: 'warming_center',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    region: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    operatingStatus: {
      type: String,
      enum: OPERATING_STATUSES,
      default: 'open',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'unverified',
      index: true,
    },
    isApprovedByAdmin: {
      type: Boolean,
      default: false,
      index: true,
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
    },
    contactEmail: {
      type: String,
      trim: true,
      default: '',
    },
    operatingHours: {
      type: String,
      trim: true,
      default: '24/7 Emergency Operations',
    },
    amenities: {
      type: [String],
      default: [],
    },
    supportedCategories: {
      type: [String],
      default: ['emergency_shelter', 'blankets', 'food_water'],
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

resourceCenterSchema.index({ location: '2dsphere' });
resourceCenterSchema.index({ city: 1, operatingStatus: 1, isApprovedByAdmin: 1 });

export const ResourceCenter = mongoose.model('ResourceCenter', resourceCenterSchema);

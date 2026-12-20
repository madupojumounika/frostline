import mongoose from 'mongoose';
import { REQUEST_CATEGORIES, REQUEST_STATUSES, URGENCY_LEVELS } from '../config/constants.js';

const matchAlternativeSchema = new mongoose.Schema(
  {
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceCenter',
    },
    centerName: String,
    matchScore: Number,
    distanceKm: Number,
    availableCapacity: Number,
    verificationStatus: String,
    reason: String,
  },
  { _id: false }
);

const emergencyRequestSchema = new mongoose.Schema(
  {
    referenceCode: {
      type: String,
      unique: true,
      index: true,
    },
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: REQUEST_CATEGORIES,
      required: true,
      index: true,
    },
    peopleCount: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      default: 1,
    },
    urgency: {
      type: String,
      enum: URGENCY_LEVELS,
      required: true,
      default: 'high',
      index: true,
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'submitted',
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
      address: {
        type: String,
        required: true,
        trim: true,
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
        default: 'Metro Core',
        index: true,
      },
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    requiredSupplies: {
      blankets: { type: Number, default: 0, min: 0 },
      warmClothing: { type: Number, default: 0, min: 0 },
      foodPacks: { type: Number, default: 0, min: 0 },
      waterUnits: { type: Number, default: 0, min: 0 },
      heatingUnits: { type: Number, default: 0, min: 0 },
      medicalKits: { type: Number, default: 0, min: 0 },
    },
    contactName: {
      type: String,
      required: true,
      trim: true,
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
    },
    attachmentUrl: {
      type: String,
      default: null,
    },
    recommendedCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceCenter',
      default: null,
    },
    matchScore: {
      type: Number,
      default: null,
    },
    matchExplanation: {
      type: String,
      default: '',
    },
    matchBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    alternativeCenters: {
      type: [matchAlternativeSchema],
      default: [],
    },
    assignedCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceCenter',
      default: null,
      index: true,
    },
    assignedVolunteerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VolunteerProfile',
      default: null,
      index: true,
    },
    centerAllocationStatus: {
      type: String,
      enum: ['none', 'pending', 'accepted', 'rejected'],
      default: 'none',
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
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalationReason: {
      type: String,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionConfirmedByCitizen: {
      type: Boolean,
      default: false,
    },
    resolutionNotes: {
      type: String,
      default: '',
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    aiClassification: {
      source: {
        type: String,
        enum: ['bedrock', 'fallback', 'unavailable'],
        default: 'unavailable',
      },
      resourceTypes: {
        type: [String],
        default: [],
      },
      quantities: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
      summary: {
        type: String,
        default: '',
        maxlength: 500,
      },
      advisoryUrgency: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium',
      },
      severity: {
        type: String,
        enum: ['Low', 'Medium', 'High', 'Critical'],
        default: 'Medium',
      },
      category: {
        type: String,
        default: 'other',
      },
      explanation: {
        type: String,
        default: '',
        maxlength: 500,
      },
      requiredResources: {
        type: [String],
        default: [],
      },
      responsePriority: {
        type: String,
        enum: ['immediate', 'high', 'routine'],
        default: 'routine',
      },
      priority: {
        type: String,
        enum: ['Low', 'Medium', 'High', 'Critical'],
        default: 'Medium',
      },
      recommendedAction: {
        type: String,
        default: '',
        maxlength: 500,
      },
      suggestedDepartment: {
        type: String,
        default: '',
        maxlength: 120,
      },
      confidence: {
        type: Number,
        min: 0,
        max: 1,
        default: null,
      },
      needsHumanReview: {
        type: Boolean,
        default: false,
      },
    },
    attachmentKey: {
      type: String,
      default: null,
    },
    attachmentMetadata: {
      provider: { type: String, enum: ['local', 's3'], default: 'local' },
      mimeType: { type: String, default: null },
      sizeBytes: { type: Number, default: 0, min: 0 },
      originalName: { type: String, default: null, maxlength: 255 },
    },
    statusTimeline: {
      type: [{
        status: { type: String, enum: REQUEST_STATUSES, required: true },
        at: { type: Date, default: Date.now },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        note: { type: String, default: '', maxlength: 500 },
      }],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

emergencyRequestSchema.index({ location: '2dsphere' });
emergencyRequestSchema.index({ status: 1, urgency: 1, createdAt: -1 });
emergencyRequestSchema.index({ 'location.region': 1, category: 1 });

emergencyRequestSchema.pre('validate', function setReferenceCode(next) {
  if (!this.referenceCode) {
    const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
    this.referenceCode = `FL-${Date.now().toString().slice(-5)}-${suffix}`;
  }
  next();
});

export const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);

import { z } from 'zod';
import { OPERATING_STATUSES, REQUEST_CATEGORIES, VERIFICATION_STATUSES } from '../config/constants.js';

export const createCenterSchema = z.object({
  name: z.string().trim().min(3).max(160),
  centerType: z
    .enum(['warming_center', 'overnight_shelter', 'supply_hub', 'medical_post', 'community_hall'])
    .default('warming_center'),
  description: z.string().trim().max(1000).optional().default(''),
  address: z.string().trim().min(4).max(250),
  city: z.string().trim().min(2).max(80),
  region: z.string().trim().min(2).max(80),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  operatingStatus: z.enum(OPERATING_STATUSES).default('open'),
  contactPhone: z.string().trim().min(7).max(30),
  contactEmail: z.string().trim().email().optional().or(z.literal('')).default(''),
  operatingHours: z.string().trim().max(120).default('24/7 Emergency Operations'),
  amenities: z.array(z.string().trim()).optional().default([]),
  supportedCategories: z.array(z.enum(REQUEST_CATEGORIES)).optional(),
  inventory: z
    .object({
      bedsTotal: z.coerce.number().int().min(0).default(20),
      bedsAvailable: z.coerce.number().int().min(0).default(20),
      blanketsAvailable: z.coerce.number().int().min(0).default(40),
      clothingAvailable: z.coerce.number().int().min(0).default(25),
      foodPacksAvailable: z.coerce.number().int().min(0).default(50),
      waterUnitsAvailable: z.coerce.number().int().min(0).default(80),
      heatingUnitsAvailable: z.coerce.number().int().min(0).default(10),
      medicalKitsAvailable: z.coerce.number().int().min(0).default(10),
      lowStockThreshold: z.coerce.number().int().min(0).default(10),
    })
    .optional(),
});

export const updateCenterSchema = createCenterSchema.partial().omit({ inventory: true });

export const updateInventorySchema = z.object({
  bedsTotal: z.coerce.number().int().min(0).optional(),
  bedsAvailable: z.coerce.number().int().min(0).optional(),
  blanketsAvailable: z.coerce.number().int().min(0).optional(),
  clothingAvailable: z.coerce.number().int().min(0).optional(),
  foodPacksAvailable: z.coerce.number().int().min(0).optional(),
  waterUnitsAvailable: z.coerce.number().int().min(0).optional(),
  heatingUnitsAvailable: z.coerce.number().int().min(0).optional(),
  medicalKitsAvailable: z.coerce.number().int().min(0).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  operatingStatus: z.enum(OPERATING_STATUSES).optional(),
});

export const verifyCenterSchema = z.object({
  verificationStatus: z.enum(VERIFICATION_STATUSES),
  isApprovedByAdmin: z.boolean(),
});

export const centerRequestDecisionSchema = z.object({
  decision: z.enum(['accept', 'reject']),
  reason: z.string().trim().max(500).optional(),
});

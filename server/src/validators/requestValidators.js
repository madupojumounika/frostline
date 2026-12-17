import { z } from 'zod';
import { REQUEST_CATEGORIES, REQUEST_STATUSES, URGENCY_LEVELS } from '../config/constants.js';

export const createRequestSchema = z.object({
  category: z.enum(REQUEST_CATEGORIES),
  peopleCount: z.coerce.number().int().min(1).max(100),
  urgency: z.enum(URGENCY_LEVELS),
  address: z.string().trim().min(3, 'Current location address is required').max(250),
  city: z.string().trim().min(2).max(80).default('Minneapolis'),
  region: z.string().trim().min(2).max(80).default('Metro Core'),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: z.string().trim().min(10, 'Please describe the situation (at least 10 chars)').max(2000),
  contactName: z.string().trim().min(2, 'Contact name is required').max(120),
  contactPhone: z.string().trim().min(7, 'Contact phone is required').max(30),
  requiredSupplies: z
    .object({
      blankets: z.coerce.number().int().min(0).max(200).default(0),
      warmClothing: z.coerce.number().int().min(0).max(200).default(0),
      foodPacks: z.coerce.number().int().min(0).max(200).default(0),
      waterUnits: z.coerce.number().int().min(0).max(200).default(0),
      heatingUnits: z.coerce.number().int().min(0).max(50).default(0),
      medicalKits: z.coerce.number().int().min(0).max(50).default(0),
    })
    .optional()
    .default({}),
});

export const assignRequestSchema = z.object({
  centerId: z.string().min(10).optional(),
  volunteerId: z.string().min(10).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateRequestStatusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  notes: z.string().trim().max(1000).optional(),
  confirmedByCitizen: z.boolean().optional(),
});

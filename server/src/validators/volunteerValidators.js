import { z } from 'zod';

export const updateVolunteerProfileSchema = z.object({
  availabilityStatus: z.enum(['available', 'offline', 'busy']).optional(),
  vehicleType: z.enum(['none', 'sedan', 'awd_suv', 'van', 'truck']).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(150).optional(),
  skills: z.array(z.string().trim()).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  region: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export const assignmentActionSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

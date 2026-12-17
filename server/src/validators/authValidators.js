import { z } from 'zod';
import { ROLES } from '../config/constants.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  role: z.enum([ROLES.CITIZEN, ROLES.VOLUNTEER, ROLES.PROVIDER, ROLES.ADMIN]).default(ROLES.CITIZEN),
  phone: z.string().trim().max(30).optional().default(''),
  city: z.string().trim().max(80).optional().default('Minneapolis'),
  region: z.string().trim().max(80).optional().default('Metro Core'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const onboardingSchema = z.object({
  phone: z.string().trim().min(7, 'Phone number is required').max(30),
  city: z.string().trim().min(2, 'City is required').max(80),
  region: z.string().trim().min(2, 'Region is required').max(80),
  vehicleType: z.enum(['none', 'sedan', 'awd_suv', 'van', 'truck']).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(150).optional(),
  skills: z.array(z.string().trim()).optional(),
  coordinates: z.array(z.number()).length(2).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  city: z.string().trim().min(2).max(80),
  region: z.string().trim().min(2).max(80),
  vehicleType: z.enum(['none', 'sedan', 'awd_suv', 'van', 'truck']).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(150).optional(),
  skills: z.array(z.string().trim()).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

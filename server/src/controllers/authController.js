import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordActivity } from '../services/auditService.js';

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

const ALLOWED_PUBLIC_ROLES = new Set([ROLES.CITIZEN, ROLES.VOLUNTEER, ROLES.PROVIDER]);

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, city, region } = req.body;

  if (role && !ALLOWED_PUBLIC_ROLES.has(role)) {
    throw new ApiError(
      403,
      'Public registration is restricted to citizen, volunteer, and provider roles.'
    );
  }
  const safeRole = role || ROLES.CITIZEN;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: safeRole,
    phone,
    city,
    region,
    onboardingCompleted: safeRole === ROLES.CITIZEN && Boolean(phone && city),
  });

  if (safeRole === ROLES.VOLUNTEER) {
    await VolunteerProfile.create({
      userId: user._id,
      city: city || 'Minneapolis',
      region: region || 'Metro Core',
      phone: phone || '',
      availabilityStatus: 'available',
    });
  }

  await recordActivity({
    actor: user,
    action: 'USER_REGISTERED',
    entityType: 'auth',
    entityId: user._id,
    summary: `New ${user.role} account registered (${user.email}).`,
  });

  const token = signToken(user);
  res.status(201).json({
    success: true,
    token,
    user: user.toSafeObject(),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  res.json({
    success: true,
    token,
    user: user.toSafeObject(),
  });
});

export const getMe = asyncHandler(async (req, res) => {
  let volunteerProfile = null;
  if (req.user.role === ROLES.VOLUNTEER) {
    volunteerProfile = await VolunteerProfile.findOne({ userId: req.user._id });
  }
  res.json({
    success: true,
    user: req.user.toSafeObject(),
    volunteerProfile,
  });
});

export const completeOnboarding = asyncHandler(async (req, res) => {
  const { phone, city, region, vehicleType, maxDistanceKm, skills, coordinates } = req.body;

  req.user.phone = phone;
  req.user.city = city;
  req.user.region = region;
  req.user.onboardingCompleted = true;
  await req.user.save();

  let volunteerProfile = null;
  if (req.user.role === ROLES.VOLUNTEER) {
    volunteerProfile = await VolunteerProfile.findOneAndUpdate(
      { userId: req.user._id },
      {
        $set: {
          phone,
          city,
          region,
          ...(vehicleType ? { vehicleType } : {}),
          ...(maxDistanceKm ? { maxDistanceKm } : {}),
          ...(skills ? { skills } : {}),
          ...(coordinates
            ? { currentLocation: { type: 'Point', coordinates } }
            : {}),
        },
      },
      { new: true, upsert: true }
    );
  }

  await recordActivity({
    actor: req.user,
    action: 'ONBOARDING_COMPLETED',
    entityType: 'auth',
    entityId: req.user._id,
    summary: `${req.user.name} completed ${req.user.role} onboarding.`,
  });

  res.json({
    success: true,
    user: req.user.toSafeObject(),
    volunteerProfile,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  let demoResetToken = null;
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    if (env.nodeEnv !== 'production') {
      demoResetToken = rawToken;
    }
  }

  res.json({
    success: true,
    message:
      'If an account exists for that email, password reset instructions have been generated.',
    ...(demoResetToken ? { devResetToken: demoResetToken } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Reset token is invalid or has expired.');
  }

  user.passwordHash = await User.hashPassword(password);
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpiresAt = undefined;
  await user.save();

  await recordActivity({
    actor: user,
    action: 'PASSWORD_RESET',
    entityType: 'auth',
    entityId: user._id,
    summary: `Password reset completed for ${user.email}.`,
  });

  res.json({
    success: true,
    message: 'Password updated successfully. You may now sign in.',
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, city, region, vehicleType, maxDistanceKm, skills } = req.body;

  req.user.name = name;
  req.user.phone = phone;
  req.user.city = city;
  req.user.region = region;
  await req.user.save();

  let volunteerProfile = null;
  if (req.user.role === ROLES.VOLUNTEER) {
    volunteerProfile = await VolunteerProfile.findOneAndUpdate(
      { userId: req.user._id },
      {
        $set: {
          phone,
          city,
          region,
          ...(vehicleType ? { vehicleType } : {}),
          ...(maxDistanceKm ? { maxDistanceKm } : {}),
          ...(skills ? { skills } : {}),
        },
      },
      { new: true }
    );
  }

  await recordActivity({
    actor: req.user,
    action: 'PROFILE_UPDATED',
    entityType: 'auth',
    entityId: req.user._id,
    summary: `${req.user.name} updated account profile settings.`,
  });

  res.json({
    success: true,
    user: req.user.toSafeObject(),
    volunteerProfile,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const userWithPass = await User.findById(req.user._id).select('+passwordHash');
  const isMatch = await userWithPass.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  userWithPass.passwordHash = await User.hashPassword(newPassword);
  await userWithPass.save();

  await recordActivity({
    actor: req.user,
    action: 'PASSWORD_CHANGED',
    entityType: 'auth',
    entityId: req.user._id,
    summary: `${req.user.name} changed account password.`,
  });

  res.json({
    success: true,
    message: 'Password changed successfully.',
  });
});

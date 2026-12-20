import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { Assignment } from '../models/Assignment.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { calculateDistanceKm } from '../utils/geo.js';
import {
  assignRequestCoordination,
  processVolunteerAssignmentDecision,
} from '../services/coordinationService.js';
import { recordActivity } from '../services/auditService.js';

export const getVolunteerDashboardData = asyncHandler(async (req, res) => {
  let profile = await VolunteerProfile.findOne({ userId: req.user._id }).populate(
    'userId',
    'name email phone city region'
  );

  if (!profile) {
    profile = await VolunteerProfile.create({
      userId: req.user._id,
      city: req.user.city || 'Minneapolis',
      region: req.user.region || 'Metro Core',
      phone: req.user.phone || '',
      availabilityStatus: 'available',
    });
    profile = await profile.populate('userId', 'name email phone city region');
  }

  const [assignedList, historyList, openRequests] = await Promise.all([
    Assignment.find({
      volunteerId: profile._id,
      status: { $in: ['pending', 'accepted', 'in_progress'] },
    })
      .sort({ createdAt: -1 })
      .populate({
        path: 'requestId',
        populate: [
          { path: 'assignedCenterId', select: 'name address city location contactPhone' },
          { path: 'recommendedCenterId', select: 'name address city location contactPhone' },
        ],
      })
      .populate('centerId', 'name address city location contactPhone')
      .lean(),
    Assignment.find({
      volunteerId: profile._id,
      status: { $in: ['completed', 'declined', 'reassigned', 'cancelled'] },
    })
      .sort({ updatedAt: -1 })
      .limit(20)
      .populate('requestId', 'referenceCode category urgency peopleCount location status')
      .populate('centerId', 'name address')
      .lean(),
    EmergencyRequest.find({
      status: { $in: ['submitted', 'matched', 'escalated'] },
      assignedVolunteerId: null,
    })
      .select('-contactName -contactPhone -citizenId')
      .sort({ urgency: -1, createdAt: -1 })
      .limit(25)
      .populate('recommendedCenterId', 'name address city location')
      .lean(),
  ]);

  const volCoords = profile.currentLocation?.coordinates || [-93.265, 44.9778];
  const nearbyRequests = openRequests
    .map((reqDoc) => ({
      ...reqDoc,
      distanceKm: calculateDistanceKm(volCoords, reqDoc.location?.coordinates),
    }))
    .filter((reqDoc) => reqDoc.distanceKm <= (profile.maxDistanceKm || 25) + 15)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  res.json({
    success: true,
    profile,
    activeAssignments: assignedList,
    nearbyRequests,
    history: historyList,
  });
});

export const updateVolunteerProfile = asyncHandler(async (req, res) => {
  const profile = await VolunteerProfile.findOne({ userId: req.user._id });
  if (!profile) throw new ApiError(404, 'Volunteer profile not found.');

  if (
    req.body.availabilityStatus === 'available' &&
    profile.activeAssignmentId !== null
  ) {
    throw new ApiError(
      400,
      'You currently have an active assignment. Complete or decline it before switching to available.'
    );
  }

  const updates = { ...req.body, lastActiveAt: new Date() };
  if (req.body.lat !== undefined && req.body.lng !== undefined) {
    updates.currentLocation = {
      type: 'Point',
      coordinates: [req.body.lng, req.body.lat],
    };
    delete updates.lat;
    delete updates.lng;
  }

  const updated = await VolunteerProfile.findByIdAndUpdate(profile._id, updates, {
    new: true,
  }).populate('userId', 'name email phone city region');

  await recordActivity({
    actor: req.user,
    action: 'VOLUNTEER_PROFILE_UPDATED',
    entityType: 'volunteer',
    entityId: updated._id,
    summary: `${req.user.name} updated volunteer status to '${updated.availabilityStatus}'.`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('role:admin').emit('volunteer:updated', {
      volunteerId: updated._id,
      availabilityStatus: updated.availabilityStatus,
    });
  }

  res.json({
    success: true,
    profile: updated,
  });
});

export const claimNearbyRequest = asyncHandler(async (req, res) => {
  const profile = await VolunteerProfile.findOne({ userId: req.user._id });
  if (!profile) throw new ApiError(404, 'Volunteer profile not found.');

  if (profile.availabilityStatus !== 'available' || profile.activeAssignmentId) {
    throw new ApiError(409, 'You must be available with no active assignment to claim a request.');
  }

  const requestDoc = await EmergencyRequest.findById(req.params.requestId);
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');
  if (requestDoc.assignedVolunteerId) {
    throw new ApiError(409, 'This request has already been claimed by another volunteer.');
  }

  const result = await assignRequestCoordination({
    requestId: requestDoc._id,
    centerId: requestDoc.recommendedCenterId || requestDoc.assignedCenterId,
    volunteerId: profile._id,
    actor: req.user,
    notes: 'Self-claimed by nearby verified volunteer.',
  });

  res.json({
    success: true,
    ...result,
  });
});

export const handleAssignmentAction = asyncHandler(async (req, res) => {
  const { action } = req.params;
  const { reason, notes } = req.body;

  const result = await processVolunteerAssignmentDecision({
    assignmentId: req.params.assignmentId,
    volunteerUser: req.user,
    action,
    reason,
    notes,
  });

  res.json({
    success: true,
    ...result,
  });
});

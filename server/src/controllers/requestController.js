import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { ResourceCenter } from '../models/ResourceCenter.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { Assignment } from '../models/Assignment.js';
import { User } from '../models/User.js';
import { ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { evaluateMatchesForRequest } from '../services/matchingService.js';
import {
  assignRequestCoordination,
  releaseCenterCapacity,
} from '../services/coordinationService.js';
import { storageService } from '../services/cloud/storageService.js';
import { notificationService } from '../services/cloud/notificationService.js';
import { eventBusService } from '../services/cloud/eventBusService.js';
import { recordActivity } from '../services/auditService.js';
import { classifyCitizenRequest } from '../services/cloud/bedrockService.js';
import { APPLICATION_EVENTS } from '../services/cloud/eventBusService.js';

export const createEmergencyRequest = asyncHandler(async (req, res) => {
  const {
    category,
    peopleCount,
    urgency,
    address,
    city,
    region,
    lat,
    lng,
    description,
    contactName,
    contactPhone,
    requiredSupplies,
  } = req.body;

  let attachmentUrl = null;
  let attachmentKey = null;
  let attachmentMetadata = null;
  if (req.file) {
    const uploaded = await storageService.uploadFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      folder: 'requests',
    });
    attachmentUrl = uploaded.url;
    attachmentKey = uploaded.key;
    attachmentMetadata = {
      provider: uploaded.provider,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.size,
      originalName: req.file.originalname,
    };
  }

  const aiClassification = await classifyCitizenRequest({
    description,
    peopleCount,
    category,
    requiredSupplies: requiredSupplies || {},
  });

  let requestDoc;
  try {
    requestDoc = await EmergencyRequest.create({
      citizenId: req.user._id,
      category,
      peopleCount,
      urgency,
      status: 'submitted',
      location: {
        type: 'Point',
        coordinates: [lng, lat],
        address,
        city,
        region,
      },
      description,
      requiredSupplies: requiredSupplies || {},
      contactName,
      contactPhone,
      attachmentUrl,
      attachmentKey,
      attachmentMetadata,
      aiClassification,
      statusTimeline: [{
        status: 'submitted',
        actorId: req.user._id,
        note: 'Citizen submitted the request.',
      }],
    });
  } catch (error) {
    if (attachmentKey) {
      await storageService.deleteFile(attachmentKey).catch(() => {});
    }
    throw error;
  }

  const matchResult = await evaluateMatchesForRequest(requestDoc);
  if (matchResult.recommended) {
    requestDoc.recommendedCenterId = matchResult.recommended.centerId;
    requestDoc.matchScore = matchResult.recommended.matchScore;
    requestDoc.matchExplanation = matchResult.recommended.reason;
    requestDoc.matchBreakdown = matchResult.recommended.scoreBreakdown;
    requestDoc.alternativeCenters = matchResult.alternatives.map((alt) => ({
      centerId: alt.centerId,
      centerName: alt.centerName,
      matchScore: alt.matchScore,
      distanceKm: alt.distanceKm,
      availableCapacity: alt.availableCapacity,
      verificationStatus: alt.verificationStatus,
      reason: alt.reason,
    }));
    requestDoc.status = 'matched';
    await requestDoc.save();
  } else if (matchResult.evaluatedCount > 0) {
    requestDoc.aiClassification = {
      ...requestDoc.aiClassification,
      needsHumanReview: true,
    };
    await requestDoc.save();
  }

  if (requestDoc.status === 'matched') {
    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
      requestId: requestDoc._id.toString(),
      status: requestDoc.status,
      timestamp: new Date().toISOString(),
    });
  }

  const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
  await notificationService.sendMany(
    admins.map((a) => a._id),
    {
      title: `New ${urgency.toUpperCase()} Request: ${requestDoc.referenceCode}`,
      message: `${category.replace('_', ' ')} for ${peopleCount} person(s) in ${city} (${address}).`,
      type: urgency === 'critical' ? 'escalation' : 'match',
      relatedRequestId: requestDoc._id,
    }
  );

  await recordActivity({
    actor: req.user,
    action: 'REQUEST_CREATED',
    entityType: 'request',
    entityId: requestDoc._id,
    summary: `Submitted ${urgency} ${category} request ${requestDoc.referenceCode} for ${peopleCount} person(s).`,
    metadata: {
      recommendedCenter: matchResult.recommended?.centerName || null,
      matchScore: matchResult.recommended?.matchScore || null,
    },
  });

  const io = req.app.get('io');
  if (io) {
    io.to('role:admin').emit('request:new', {
      requestId: requestDoc._id,
      referenceCode: requestDoc.referenceCode,
      urgency: requestDoc.urgency,
      category: requestDoc.category,
      city: requestDoc.location.city,
    });
    if (urgency === 'critical') {
      io.to('role:admin').emit('request:critical', {
        requestId: requestDoc._id,
        referenceCode: requestDoc.referenceCode,
      });
    }
  }

  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.reported, {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    urgency,
    category,
  });
  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.classified, {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    timestamp: new Date().toISOString(),
  });

  const populated = await EmergencyRequest.findById(requestDoc._id)
    .populate('recommendedCenterId', 'name address city operatingStatus verificationStatus location')
    .populate('assignedCenterId', 'name address city operatingStatus verificationStatus location');

  res.status(201).json({
    success: true,
    request: populated,
    matching: matchResult,
  });
});

export const getRequestAttachmentUrl = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id).select(
    'citizenId attachmentKey'
  );
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');

  const isOwner = requestDoc.citizenId.toString() === req.user._id.toString();
  const isCoordinator = [ROLES.ADMIN, ROLES.PROVIDER, ROLES.VOLUNTEER].includes(req.user.role);
  if (!isOwner && !isCoordinator) {
    throw new ApiError(403, 'You are not authorized to access this attachment.');
  }
  if (!requestDoc.attachmentKey) {
    throw new ApiError(404, 'No attachment is stored for this request.');
  }

  const url = await storageService.getReadUrl(requestDoc.attachmentKey);
  res.json({ success: true, url, expiresIn: 300 });
});

export const listEmergencyRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { status, urgency, category, region, search, sortBy = 'createdAt', order = 'desc' } =
    req.query;

  const filter = {};
  if (req.user.role === ROLES.CITIZEN) {
    filter.citizenId = req.user._id;
  } else if (req.user.role === ROLES.PROVIDER) {
    const ownedCenters = await ResourceCenter.find({ ownerId: req.user._id }).select('_id');
    const centerIds = ownedCenters.map((c) => c._id);
    filter.$or = [
      { assignedCenterId: { $in: centerIds } },
      { recommendedCenterId: { $in: centerIds } },
    ];
  }

  if (status && status !== 'all') filter.status = status;
  if (urgency && urgency !== 'all') filter.urgency = urgency;
  if (category && category !== 'all') filter.category = category;
  if (region && region !== 'all') filter['location.region'] = region;

  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { referenceCode: regex },
        { description: regex },
        { 'location.address': regex },
        { 'location.city': regex },
      ],
    });
  }

  const allowedSortFields = new Set(['createdAt', 'urgency', 'status', 'peopleCount', 'matchScore']);
  const sortField = allowedSortFields.has(sortBy) ? sortBy : 'createdAt';
  const sortDir = order === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    EmergencyRequest.find(filter)
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .populate('recommendedCenterId', 'name address city operatingStatus verificationStatus location')
      .populate('assignedCenterId', 'name address city operatingStatus verificationStatus location')
      .populate({
        path: 'assignedVolunteerId',
        select: 'availabilityStatus vehicleType city region userId',
        populate: { path: 'userId', select: 'name phone' },
      })
      .lean(),
    EmergencyRequest.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items,
    pagination: buildPaginationMeta({ page, limit, total }),
  });
});

export const getEmergencyRequestById = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id)
    .populate('citizenId', 'name email phone city')
    .populate('recommendedCenterId', 'name address city contactPhone operatingStatus verificationStatus location')
    .populate('assignedCenterId', 'name address city contactPhone operatingStatus verificationStatus location')
    .populate({
      path: 'assignedVolunteerId',
      select: 'availabilityStatus vehicleType skills currentLocation userId',
      populate: { path: 'userId', select: 'name phone' },
    });

  if (!requestDoc) {
    throw new ApiError(404, 'Emergency request not found.');
  }

  if (
    req.user.role === ROLES.CITIZEN &&
    requestDoc.citizenId._id.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'You are not authorized to view this emergency request.');
  }

  res.json({
    success: true,
    request: requestDoc,
  });
});

export const evaluateRequestMatch = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');

  const matchResult = await evaluateMatchesForRequest(requestDoc);
  if (matchResult.recommended) {
    requestDoc.recommendedCenterId = matchResult.recommended.centerId;
    requestDoc.matchScore = matchResult.recommended.matchScore;
    requestDoc.matchExplanation = matchResult.recommended.reason;
    requestDoc.matchBreakdown = matchResult.recommended.scoreBreakdown;
    requestDoc.alternativeCenters = matchResult.alternatives.map((alt) => ({
      centerId: alt.centerId,
      centerName: alt.centerName,
      matchScore: alt.matchScore,
      distanceKm: alt.distanceKm,
      availableCapacity: alt.availableCapacity,
      verificationStatus: alt.verificationStatus,
      reason: alt.reason,
    }));
    if (requestDoc.status === 'submitted') {
      requestDoc.status = 'matched';
    }
    await requestDoc.save();
  }

  res.json({
    success: true,
    request: requestDoc,
    matching: matchResult,
  });
});

export const assignRequest = asyncHandler(async (req, res) => {
  const { centerId, volunteerId, notes } = req.body;
  const result = await assignRequestCoordination({
    requestId: req.params.id,
    centerId,
    volunteerId,
    actor: req.user,
    notes,
  });

  res.json({
    success: true,
    ...result,
  });
});

export const updateRequestStatus = asyncHandler(async (req, res) => {
  const { status, notes, confirmedByCitizen } = req.body;
  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');

  if (
    req.user.role === ROLES.CITIZEN &&
    requestDoc.citizenId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to update this request.');
  }

  if (req.user.role === ROLES.CITIZEN) {
    if (status === 'cancelled' && !['resolved', 'cancelled'].includes(requestDoc.status)) {
      requestDoc.status = 'cancelled';
    } else if (status === 'resolved' && confirmedByCitizen) {
      requestDoc.status = 'resolved';
      requestDoc.resolvedAt = requestDoc.resolvedAt || new Date();
      requestDoc.resolutionConfirmedByCitizen = true;
    } else {
      throw new ApiError(403, 'Citizens may only cancel open requests or confirm resolution.');
    }
  } else {
    requestDoc.status = status;
    if (status === 'resolved') {
      if (!notes && req.user.role === ROLES.ADMIN) {
        requestDoc.resolutionNotes = 'Resolved by Emergency Coordinator with operational confirmation.';
      }
      requestDoc.resolvedAt = new Date();
      requestDoc.resolvedBy = req.user._id;
    }
    if (status === 'escalated') {
      requestDoc.escalatedAt = new Date();
      requestDoc.escalationReason = notes || 'Manually escalated by coordinator.';
    }
  }

  if (notes) {
    requestDoc.resolutionNotes = notes;
  }
  requestDoc.statusTimeline.push({
    status: requestDoc.status,
    actorId: req.user._id,
    note: notes || `Status changed to ${requestDoc.status}.`,
  });
  await requestDoc.save();
  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    timestamp: new Date().toISOString(),
  });

  if (['resolved', 'cancelled'].includes(requestDoc.status)) {
    const activeAssignments = await Assignment.find({
      requestId: requestDoc._id,
      status: { $in: ['pending', 'accepted', 'in_progress'] },
    });

    for (const assignment of activeAssignments) {
      assignment.status = requestDoc.status === 'resolved' ? 'completed' : 'cancelled';
      if (requestDoc.status === 'resolved') {
        assignment.completedAt = assignment.completedAt || new Date();
      }
      await assignment.save();

      await VolunteerProfile.findOneAndUpdate(
        { _id: assignment.volunteerId, activeAssignmentId: assignment._id },
        {
          $set: { availabilityStatus: 'available', activeAssignmentId: null },
          ...(requestDoc.status === 'resolved' ? { $inc: { completedCount: 1 } } : {}),
        }
      );

      if (requestDoc.status === 'cancelled' && assignment.centerId) {
        await releaseCenterCapacity(assignment.centerId, assignment.reservedCapacity);
      }
    }
  }

  await notificationService.send({
    userId: requestDoc.citizenId,
    title: `Request Status Updated: ${requestDoc.referenceCode}`,
    message: `Your emergency request is now '${requestDoc.status.replace('_', ' ')}'.`,
    type: 'status_update',
    relatedRequestId: requestDoc._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'REQUEST_STATUS_UPDATED',
    entityType: 'request',
    entityId: requestDoc._id,
    summary: `Updated ${requestDoc.referenceCode} status to '${requestDoc.status}'.`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('role:admin').emit('request:updated', {
      requestId: requestDoc._id,
      status: requestDoc.status,
    });
    io.to(`user:${requestDoc.citizenId.toString()}`).emit('request:updated', {
      requestId: requestDoc._id,
      status: requestDoc.status,
    });
  }

  res.json({
    success: true,
    request: requestDoc,
  });
});

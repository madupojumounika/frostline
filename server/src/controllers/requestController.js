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
  hasReservedCapacity,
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
    requestDoc.statusTimeline.push({
      status: 'matched',
      actorId: req.user._id,
      note: `Matched with ${matchResult.recommended.centerName} (Score ${matchResult.recommended.matchScore}/100).`,
    });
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
      transitionSeq: requestDoc.statusTimeline.length,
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
    transitionSeq: 1,
    timestamp: requestDoc.createdAt.toISOString(),
    urgency,
    category,
  });
  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.classified, {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    transitionSeq: requestDoc.statusTimeline.length,
    timestamp: new Date().toISOString(),
  });

  const populated = await EmergencyRequest.findById(requestDoc._id)
    .populate(
      'recommendedCenterId',
      'name address city operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
    )
    .populate(
      'assignedCenterId',
      'name address city operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
    );

  res.status(201).json({
    success: true,
    request: populated,
    matching: matchResult,
  });
});

function extractRefId(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return value._id.toString();
  return value.toString();
}

async function resolveProviderCenterIds(userId) {
  const ownedCenters = await ResourceCenter.find({ ownerId: userId }).select('_id');
  return ownedCenters.map((c) => c._id);
}

async function canProviderAccessRequest(requestDoc, userId) {
  const centerIds = await resolveProviderCenterIds(userId);
  if (centerIds.length === 0) return false;
  const centerIdSet = new Set(centerIds.map((id) => id.toString()));
  const assignedId = extractRefId(requestDoc.assignedCenterId);
  const recommendedId = extractRefId(requestDoc.recommendedCenterId);
  if (centerIdSet.has(assignedId) || centerIdSet.has(recommendedId)) {
    return true;
  }
  const allocation = await Assignment.findOne({
    requestId: requestDoc._id,
    centerId: { $in: centerIds },
  }).select('_id');
  return Boolean(allocation);
}

function serializeRequestForRole(requestDoc, { role, isAssignedVolunteer = false }) {
  const plain =
    typeof requestDoc.toObject === 'function' ? requestDoc.toObject() : { ...requestDoc };
  if (role === ROLES.PROVIDER) {
    if (plain.citizenId && typeof plain.citizenId === 'object') {
      const { email, ...safeCitizen } = plain.citizenId;
      plain.citizenId = safeCitizen;
    }
  } else if (role === ROLES.VOLUNTEER && !isAssignedVolunteer) {
    delete plain.citizenId;
    plain.contactName = 'Resident (visible after assignment)';
    plain.contactPhone = 'Visible after claiming assignment';
  } else if (role === ROLES.VOLUNTEER && plain.citizenId && typeof plain.citizenId === 'object') {
    const { email, ...safeCitizen } = plain.citizenId;
    plain.citizenId = safeCitizen;
  }
  return plain;
}

export const getRequestAttachmentUrl = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id).select(
    'citizenId attachmentKey attachmentMetadata assignedCenterId recommendedCenterId assignedVolunteerId status'
  );
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');

  let authorized = false;
  if (req.user.role === ROLES.ADMIN) {
    authorized = true;
  } else if (req.user.role === ROLES.CITIZEN) {
    authorized = extractRefId(requestDoc.citizenId) === req.user._id.toString();
  } else if (req.user.role === ROLES.PROVIDER) {
    authorized = await canProviderAccessRequest(requestDoc, req.user._id);
  } else if (req.user.role === ROLES.VOLUNTEER) {
    const profile = await VolunteerProfile.findOne({ userId: req.user._id }).select('_id');
    authorized = Boolean(
      profile && extractRefId(requestDoc.assignedVolunteerId) === profile._id.toString()
    );
  }

  if (!authorized) {
    throw new ApiError(403, 'You are not authorized to access this attachment.');
  }
  if (!requestDoc.attachmentKey) {
    throw new ApiError(404, 'No attachment is stored for this request.');
  }

  const storedProvider = requestDoc.attachmentMetadata?.provider;
  const activeProvider = storageService.providerName || 'local';
  if (storedProvider && storedProvider !== activeProvider) {
    throw new ApiError(404, 'Attachment is unavailable in the active storage mode.');
  }

  const downloadMode = req.query?.download === '1' || req.query?.raw === '1';
  const requestId = extractRefId(requestDoc._id) || req.params.id;

  if (downloadMode) {
    if (storageService.providerName === 'local' && typeof storageService.readFile === 'function') {
      const { buffer, mimeType } = await storageService.readFile(
        requestDoc.attachmentKey,
        requestDoc.attachmentMetadata?.mimeType || null
      );
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(buffer);
    }

    const signedUrl = await storageService.getReadUrl(requestDoc.attachmentKey, {
      requestId,
      expiresIn: 300,
    });
    if (!signedUrl) {
      throw new ApiError(404, 'Attachment file not found.');
    }
    return res.redirect(302, signedUrl);
  }

  const url = await storageService.getReadUrl(requestDoc.attachmentKey, {
    requestId,
    expiresIn: 300,
  });
  res.json({
    success: true,
    provider: storageService.providerName || 'local',
    url,
    mimeType: requestDoc.attachmentMetadata?.mimeType || null,
    expiresIn: 300,
  });
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const listEmergencyRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { status, urgency, category, region, search, sortBy = 'createdAt', order = 'desc' } =
    req.query;

  const filter = {};
  let volunteerProfileId = null;
  if (req.user.role === ROLES.CITIZEN) {
    filter.citizenId = req.user._id;
  } else if (req.user.role === ROLES.PROVIDER) {
    const centerIds = await resolveProviderCenterIds(req.user._id);
    filter.$or = [
      { assignedCenterId: { $in: centerIds } },
      { recommendedCenterId: { $in: centerIds } },
    ];
  } else if (req.user.role === ROLES.VOLUNTEER) {
    const profile = await VolunteerProfile.findOne({ userId: req.user._id }).select('_id');
    volunteerProfileId = profile?._id?.toString() || null;
    filter.$or = profile
      ? [
          { assignedVolunteerId: profile._id },
          { assignedVolunteerId: null, status: { $in: ['submitted', 'matched', 'escalated'] } },
        ]
      : [{ assignedVolunteerId: null, status: { $in: ['submitted', 'matched', 'escalated'] } }];
  }

  if (status && status !== 'all') filter.status = status;
  if (urgency && urgency !== 'all') filter.urgency = urgency;
  if (category && category !== 'all') filter.category = category;
  if (region && region !== 'all') filter['location.region'] = region;

  if (search && search.trim()) {
    const safePattern = escapeRegex(search.trim().slice(0, 100));
    const regex = new RegExp(safePattern, 'i');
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
      .populate(
        'recommendedCenterId',
        'name address city operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
      )
      .populate(
        'assignedCenterId',
        'name address city operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
      )
      .populate({
        path: 'assignedVolunteerId',
        select: 'availabilityStatus vehicleType city region userId',
        populate: { path: 'userId', select: 'name phone' },
      })
      .lean(),
    EmergencyRequest.countDocuments(filter),
  ]);

  const sanitizedItems =
    req.user.role === ROLES.VOLUNTEER
      ? items.map((item) => {
          const isAssigned =
            Boolean(volunteerProfileId) &&
            extractRefId(item.assignedVolunteerId) === volunteerProfileId;
          return serializeRequestForRole(item, {
            role: ROLES.VOLUNTEER,
            isAssignedVolunteer: isAssigned,
          });
        })
      : items;

  res.json({
    success: true,
    data: sanitizedItems,
    pagination: buildPaginationMeta({ page, limit, total }),
  });
});

export const getEmergencyRequestById = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id)
    .populate('citizenId', 'name email phone city')
    .populate(
      'recommendedCenterId',
      'name address city contactPhone operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
    )
    .populate(
      'assignedCenterId',
      'name address city contactPhone operatingStatus verificationStatus isSimulated lastVerifiedAt lastUpdatedAt location'
    )
    .populate({
      path: 'assignedVolunteerId',
      select: 'availabilityStatus vehicleType skills currentLocation userId',
      populate: { path: 'userId', select: 'name phone' },
    });

  if (!requestDoc) {
    throw new ApiError(404, 'Emergency request not found.');
  }

  let responseRequest = requestDoc;
  if (req.user.role === ROLES.ADMIN) {
    responseRequest = requestDoc;
  } else if (req.user.role === ROLES.CITIZEN) {
    if (extractRefId(requestDoc.citizenId) !== req.user._id.toString()) {
      throw new ApiError(403, 'You are not authorized to view this emergency request.');
    }
  } else if (req.user.role === ROLES.PROVIDER) {
    const allowed = await canProviderAccessRequest(requestDoc, req.user._id);
    if (!allowed) {
      throw new ApiError(403, 'You are not authorized to view this emergency request.');
    }
    responseRequest = serializeRequestForRole(requestDoc, { role: ROLES.PROVIDER });
  } else if (req.user.role === ROLES.VOLUNTEER) {
    const profile = await VolunteerProfile.findOne({ userId: req.user._id }).select('_id');
    const assignedVolId = extractRefId(requestDoc.assignedVolunteerId);
    const isAssignedVolunteer = Boolean(
      profile && assignedVolId && assignedVolId === profile._id.toString()
    );
    let hasAssignmentHistory = false;
    if (profile && !isAssignedVolunteer) {
      const assignmentRecord = await Assignment.findOne({
        requestId: requestDoc._id,
        volunteerId: profile._id,
      }).select('_id');
      hasAssignmentHistory = Boolean(assignmentRecord);
    }
    const isOpenUnassigned =
      ['submitted', 'matched', 'escalated'].includes(requestDoc.status) && !assignedVolId;

    if (!isAssignedVolunteer && !hasAssignmentHistory && !isOpenUnassigned) {
      throw new ApiError(403, 'You are not authorized to view this emergency request.');
    }
    responseRequest = serializeRequestForRole(requestDoc, {
      role: ROLES.VOLUNTEER,
      isAssignedVolunteer,
    });
  } else {
    throw new ApiError(403, 'You are not authorized to view this emergency request.');
  }

  res.json({
    success: true,
    request: responseRequest,
  });
});

export const evaluateRequestMatch = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) throw new ApiError(404, 'Emergency request not found.');

  if (![ROLES.ADMIN, ROLES.CITIZEN].includes(req.user?.role)) {
    throw new ApiError(403, 'Only emergency coordinators or the requesting citizen may trigger matching.');
  }
  if (
    req.user.role === ROLES.CITIZEN &&
    requestDoc.citizenId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'You are not authorized to run matching for this emergency request.');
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
    if (requestDoc.status === 'submitted') {
      requestDoc.status = 'matched';
      requestDoc.statusTimeline.push({
        status: 'matched',
        actorId: req.user._id,
        note: `Matched with ${matchResult.recommended.centerName} (Score ${matchResult.recommended.matchScore}/100).`,
      });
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
  if (![ROLES.ADMIN, ROLES.CITIZEN].includes(req.user?.role)) {
    throw new ApiError(
      403,
      'Volunteers must use assignment endpoints and providers must use allocation decision endpoints.'
    );
  }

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
    const isCancel = status === 'cancelled';
    const isConfirmResolve = status === 'resolved' && Boolean(confirmedByCitizen);
    if (!isCancel && !isConfirmResolve) {
      throw new ApiError(403, 'Citizens may only cancel open requests or confirm resolution.');
    }
  }

  if (['resolved', 'cancelled'].includes(requestDoc.status)) {
    throw new ApiError(409, `Emergency request is already ${requestDoc.status}.`);
  }

  let savedRequest = requestDoc;
  const timelineEntry = {
    status,
    actorId: req.user._id,
    note: notes || `Status changed to ${status}.`,
  };

  if (status === 'cancelled') {
    const previousRequest = await EmergencyRequest.findOneAndUpdate(
      {
        _id: requestDoc._id,
        status: { $nin: ['resolved', 'cancelled'] },
      },
      {
        $set: {
          status: 'cancelled',
          reservedCapacity: {},
          ...(notes ? { resolutionNotes: notes } : {}),
        },
        $push: {
          statusTimeline: timelineEntry,
        },
      },
      { new: false }
    );

    if (!previousRequest) {
      throw new ApiError(409, 'Emergency request has already been resolved or cancelled.');
    }

    const activeAssignments = await Assignment.find({
      requestId: requestDoc._id,
      status: { $in: ['pending', 'accepted', 'in_progress'] },
    });

    let assignmentReserved = null;
    let assignmentCenterId = null;

    for (const assignment of activeAssignments) {
      const cancelledAssignment = await Assignment.findOneAndUpdate(
        {
          _id: assignment._id,
          status: { $in: ['pending', 'accepted', 'in_progress'] },
        },
        {
          $set: {
            status: 'cancelled',
            reservedCapacity: {},
          },
        },
        { new: false }
      );
      if (!cancelledAssignment) continue;

      if (!assignmentReserved && hasReservedCapacity(cancelledAssignment.reservedCapacity)) {
        assignmentReserved = cancelledAssignment.reservedCapacity;
      }
      if (!assignmentCenterId && cancelledAssignment.centerId) {
        assignmentCenterId = cancelledAssignment.centerId;
      }

      await VolunteerProfile.findOneAndUpdate(
        { _id: cancelledAssignment.volunteerId, activeAssignmentId: cancelledAssignment._id },
        {
          $set: { availabilityStatus: 'available', activeAssignmentId: null },
        }
      );
    }

    const centerIdToRelease = previousRequest.assignedCenterId || assignmentCenterId;
    const capacityToRelease = hasReservedCapacity(previousRequest.reservedCapacity)
      ? previousRequest.reservedCapacity
      : assignmentReserved;

    if (centerIdToRelease && hasReservedCapacity(capacityToRelease)) {
      await releaseCenterCapacity(centerIdToRelease, capacityToRelease);
    }

    savedRequest =
      (await EmergencyRequest.findById(requestDoc._id)) ||
      Object.assign(requestDoc, {
        status: 'cancelled',
        reservedCapacity: {},
        ...(notes ? { resolutionNotes: notes } : {}),
      });
  } else {
    requestDoc.status = status;
    if (req.user.role === ROLES.CITIZEN && status === 'resolved' && confirmedByCitizen) {
      requestDoc.resolvedAt = requestDoc.resolvedAt || new Date();
      requestDoc.resolutionConfirmedByCitizen = true;
    } else if (status === 'resolved') {
      if (!notes && req.user.role === ROLES.ADMIN) {
        requestDoc.resolutionNotes = 'Resolved by Emergency Coordinator with operational confirmation.';
      }
      requestDoc.resolvedAt = new Date();
      requestDoc.resolvedBy = req.user._id;
    } else if (status === 'escalated') {
      requestDoc.escalatedAt = new Date();
      requestDoc.escalationReason = notes || 'Manually escalated by coordinator.';
    }

    if (notes) {
      requestDoc.resolutionNotes = notes;
    }
    requestDoc.statusTimeline.push(timelineEntry);
    await requestDoc.save();

    if (status === 'resolved') {
      const activeAssignments = await Assignment.find({
        requestId: requestDoc._id,
        status: { $in: ['pending', 'accepted', 'in_progress'] },
      });

      for (const assignment of activeAssignments) {
        assignment.status = 'completed';
        assignment.completedAt = assignment.completedAt || new Date();
        await assignment.save();

        await VolunteerProfile.findOneAndUpdate(
          { _id: assignment.volunteerId, activeAssignmentId: assignment._id },
          {
            $set: { availabilityStatus: 'available', activeAssignmentId: null },
            $inc: { completedCount: 1 },
          }
        );
      }
    }
    savedRequest = requestDoc;
  }

  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
    requestId: savedRequest._id.toString(),
    status: savedRequest.status,
    transitionSeq: savedRequest.statusTimeline?.length || 1,
    timestamp: new Date().toISOString(),
  });

  await notificationService.send({
    userId: savedRequest.citizenId,
    title: `Request Status Updated: ${savedRequest.referenceCode}`,
    message: `Your emergency request is now '${savedRequest.status.replace('_', ' ')}'.`,
    type: 'status_update',
    relatedRequestId: savedRequest._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'REQUEST_STATUS_UPDATED',
    entityType: 'request',
    entityId: savedRequest._id,
    summary: `Updated ${savedRequest.referenceCode} status to '${savedRequest.status}'.`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('role:admin').emit('request:updated', {
      requestId: savedRequest._id,
      status: savedRequest.status,
    });
    io.to(`user:${savedRequest.citizenId.toString()}`).emit('request:updated', {
      requestId: savedRequest._id,
      status: savedRequest.status,
    });
  }

  res.json({
    success: true,
    request: savedRequest,
  });
});

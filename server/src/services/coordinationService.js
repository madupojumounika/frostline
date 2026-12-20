import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { Assignment } from '../models/Assignment.js';
import { User } from '../models/User.js';
import { ROLES } from '../config/constants.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { evaluateMatchesForRequest, findBestAvailableVolunteer } from './matchingService.js';
import { notificationService } from './cloud/notificationService.js';
import { eventBusService } from './cloud/eventBusService.js';
import { recordActivity } from './auditService.js';
import { APPLICATION_EVENTS } from './cloud/eventBusService.js';

let ioInstance = null;

export function registerCoordinationSocket(io) {
  ioInstance = io;
}

function emitSocket(room, event, payload) {
  if (ioInstance) {
    ioInstance.to(room).emit(event, payload);
  }
}

function computeReservationAmounts(request) {
  const people = Math.max(1, request.peopleCount || 1);
  const s = request.requiredSupplies || {};
  return {
    beds: request.category === 'emergency_shelter' ? people : 0,
    blankets:
      request.category === 'blankets' ? Math.max(people, s.blankets || 0) : s.blankets || 0,
    clothing:
      request.category === 'warm_clothing'
        ? Math.max(people, s.warmClothing || 0)
        : s.warmClothing || 0,
    foodPacks:
      request.category === 'food_water' ? Math.max(people, s.foodPacks || 0) : s.foodPacks || 0,
    waterUnits: request.category === 'food_water' ? Math.max(people, s.waterUnits || 0) : s.waterUnits || 0,
    heatingUnits:
      request.category === 'heating_assistance'
        ? Math.max(1, s.heatingUnits || 1)
        : s.heatingUnits || 0,
    medicalKits:
      request.category === 'medical_assistance'
        ? Math.max(1, s.medicalKits || 1)
        : s.medicalKits || 0,
  };
}

export async function reserveCenterCapacity(centerId, request) {
  const center = await ResourceCenter.findById(centerId);
  if (!center || !center.isApprovedByAdmin || center.operatingStatus === 'closed') {
    throw new ApiError(409, 'Selected resource center is closed or unapproved.');
  }

  const needed = computeReservationAmounts(request);
  const filter = {
    centerId,
    bedsAvailable: { $gte: needed.beds },
    blanketsAvailable: { $gte: needed.blankets },
    clothingAvailable: { $gte: needed.clothing },
    foodPacksAvailable: { $gte: needed.foodPacks },
    waterUnitsAvailable: { $gte: needed.waterUnits },
    heatingUnitsAvailable: { $gte: needed.heatingUnits },
    medicalKitsAvailable: { $gte: needed.medicalKits },
  };

  const updatedInventory = await ResourceInventory.findOneAndUpdate(
    filter,
    {
      $inc: {
        bedsAvailable: -needed.beds,
        bedsReserved: needed.beds,
        blanketsAvailable: -needed.blankets,
        blanketsReserved: needed.blankets,
        clothingAvailable: -needed.clothing,
        clothingReserved: needed.clothing,
        foodPacksAvailable: -needed.foodPacks,
        foodPacksReserved: needed.foodPacks,
        waterUnitsAvailable: -needed.waterUnits,
        heatingUnitsAvailable: -needed.heatingUnits,
        medicalKitsAvailable: -needed.medicalKits,
      },
      $set: { lastUpdatedAt: new Date() },
    },
    { new: true }
  );

  if (!updatedInventory) {
    throw new ApiError(
      409,
      'Insufficient available capacity at this resource center. Please select an alternative recommendation.'
    );
  }

  if (updatedInventory.bedsTotal > 0 && updatedInventory.bedsAvailable === 0) {
    await ResourceCenter.findByIdAndUpdate(centerId, {
      operatingStatus: 'full',
      lastUpdatedAt: new Date(),
    });
  }

  return { reserved: needed, inventory: updatedInventory, center };
}

const RESERVED_CAPACITY_FIELDS = [
  'beds',
  'blankets',
  'clothing',
  'foodPacks',
  'waterUnits',
  'heatingUnits',
  'medicalKits',
];

export function hasReservedCapacity(reserved = {}) {
  if (!reserved || typeof reserved !== 'object') return false;
  return RESERVED_CAPACITY_FIELDS.some((field) => Number(reserved[field]) > 0);
}

export async function releaseCenterCapacity(centerId, reserved = {}) {
  if (!centerId || !hasReservedCapacity(reserved)) return null;

  const updated = await ResourceInventory.findOneAndUpdate(
    {
      centerId,
      bedsReserved: { $gte: reserved.beds || 0 },
      blanketsReserved: { $gte: reserved.blankets || 0 },
      clothingReserved: { $gte: reserved.clothing || 0 },
      foodPacksReserved: { $gte: reserved.foodPacks || 0 },
    },
    {
      $inc: {
        bedsAvailable: reserved.beds || 0,
        bedsReserved: -(reserved.beds || 0),
        blanketsAvailable: reserved.blankets || 0,
        blanketsReserved: -(reserved.blankets || 0),
        clothingAvailable: reserved.clothing || 0,
        clothingReserved: -(reserved.clothing || 0),
        foodPacksAvailable: reserved.foodPacks || 0,
        foodPacksReserved: -(reserved.foodPacks || 0),
        waterUnitsAvailable: reserved.waterUnits || 0,
        heatingUnitsAvailable: reserved.heatingUnits || 0,
        medicalKitsAvailable: reserved.medicalKits || 0,
      },
      $set: { lastUpdatedAt: new Date() },
    },
    { new: true }
  );

  if (updated && updated.bedsAvailable > 0) {
    await ResourceCenter.findOneAndUpdate(
      { _id: centerId, operatingStatus: 'full' },
      { operatingStatus: 'open', lastUpdatedAt: new Date() }
    );
  }

  return updated;
}

export async function assignRequestCoordination({
  requestId,
  centerId,
  volunteerId,
  actor,
  notes = '',
}) {
  const request = await EmergencyRequest.findById(requestId);
  if (!request) {
    throw new ApiError(404, 'Emergency request not found.');
  }
  if (['resolved', 'cancelled'].includes(request.status)) {
    throw new ApiError(400, `Cannot assign a request that is already ${request.status}.`);
  }

  const targetCenterId = centerId || request.recommendedCenterId || request.assignedCenterId;
  let reservedCapacity = {};
  let centerDoc = null;

  if (request.assignedCenterId && targetCenterId && request.assignedCenterId.toString() !== targetCenterId.toString()) {
    const prevAssignment = await Assignment.findOne({
      requestId: request._id,
      status: { $in: ['pending', 'accepted', 'in_progress'] },
    });
    const prevReserved = hasReservedCapacity(request.reservedCapacity)
      ? request.reservedCapacity
      : prevAssignment?.reservedCapacity;
    if (hasReservedCapacity(prevReserved)) {
      await releaseCenterCapacity(request.assignedCenterId, prevReserved);
    }
    request.reservedCapacity = {};
    if (prevAssignment && hasReservedCapacity(prevAssignment.reservedCapacity)) {
      prevAssignment.reservedCapacity = {};
      await prevAssignment.save();
    }
  }

  if (targetCenterId && (!request.assignedCenterId || request.assignedCenterId.toString() !== targetCenterId.toString())) {
    const reservation = await reserveCenterCapacity(targetCenterId, request);
    reservedCapacity = reservation.reserved;
    centerDoc = reservation.center;
    request.reservedCapacity = reservedCapacity;
  } else if (targetCenterId) {
    centerDoc = await ResourceCenter.findById(targetCenterId);
  }

  let lockedVolunteer = null;
  const isSameVolunteer =
    volunteerId &&
    request.assignedVolunteerId &&
    request.assignedVolunteerId.toString() === volunteerId.toString();

  if (volunteerId && !isSameVolunteer) {
    lockedVolunteer = await VolunteerProfile.findOneAndUpdate(
      {
        _id: volunteerId,
        availabilityStatus: 'available',
        activeAssignmentId: null,
      },
      {
        $set: {
          availabilityStatus: 'assigned',
          lastActiveAt: new Date(),
        },
      },
      { new: true }
    ).populate('userId', 'name email');

    if (!lockedVolunteer) {
      if (targetCenterId && Object.keys(reservedCapacity).length > 0) {
        await releaseCenterCapacity(targetCenterId, reservedCapacity);
      }
      throw new ApiError(
        409,
        'Volunteer is no longer available or already has an active assignment.'
      );
    }
  } else if (isSameVolunteer) {
    lockedVolunteer = await VolunteerProfile.findById(volunteerId).populate('userId', 'name email');
  }

  if (volunteerId && !isSameVolunteer && lockedVolunteer) {
    const priorAssignments = await Assignment.find({
      requestId: request._id,
      status: { $in: ['pending', 'accepted', 'in_progress'] },
    });
    for (const prior of priorAssignments) {
      prior.status = 'reassigned';
      await prior.save();
      await VolunteerProfile.findOneAndUpdate(
        { _id: prior.volunteerId, activeAssignmentId: prior._id },
        { $set: { availabilityStatus: 'available', activeAssignmentId: null } }
      );
    }
  }

  let assignment = null;
  if (isSameVolunteer) {
    assignment = await Assignment.findOneAndUpdate(
      {
        requestId: request._id,
        volunteerId: lockedVolunteer._id,
        status: { $in: ['pending', 'accepted', 'in_progress'] },
      },
      {
        $set: {
          centerId: centerDoc?._id || null,
          ...(Object.keys(reservedCapacity).length > 0 ? { reservedCapacity } : {}),
          ...(notes ? { progressNotes: notes } : {}),
        },
      },
      { new: true }
    );
  } else if (lockedVolunteer) {
    assignment = await Assignment.create({
      requestId: request._id,
      volunteerId: lockedVolunteer._id,
      centerId: centerDoc?._id || null,
      assignedBy: actor._id,
      status: 'pending',
      reservedCapacity,
      progressNotes: notes,
    });

    lockedVolunteer.activeAssignmentId = assignment._id;
    await lockedVolunteer.save();
  }

  request.assignedCenterId = centerDoc?._id || request.assignedCenterId;
  request.assignedVolunteerId = lockedVolunteer?._id || request.assignedVolunteerId;
  request.status = lockedVolunteer ? 'assigned' : centerDoc ? 'matched' : request.status;
  if (centerDoc) {
    request.centerAllocationStatus = 'pending';
  }
  if (lockedVolunteer || centerDoc) {
    request.statusTimeline.push({
      status: request.status,
      actorId: actor?._id || null,
      note: `Assigned${centerDoc ? ` center ${centerDoc.name}` : ''}${
        lockedVolunteer ? ` and volunteer ${lockedVolunteer.userId?.name || 'responder'}` : ''
      }.`.trim(),
    });
  }
  await request.save();

  await notificationService.send({
    userId: request.citizenId,
    title: 'Help Coordinated for Your Request',
    message: lockedVolunteer
      ? `Volunteer ${lockedVolunteer.userId?.name || 'responder'} has been assigned to your request (${request.referenceCode})${centerDoc ? ` via ${centerDoc.name}` : ''}.`
      : `${centerDoc?.name || 'A resource center'} has been matched to your request (${request.referenceCode}).`,
    type: 'assignment',
    relatedRequestId: request._id,
  });

  if (lockedVolunteer?.userId?._id) {
    await notificationService.send({
      userId: lockedVolunteer.userId._id,
      title: `New ${request.urgency.toUpperCase()} Assignment (${request.referenceCode})`,
      message: `You have been assigned to assist ${request.peopleCount} person(s) near ${request.location.address}. Please accept or decline.`,
      type: 'assignment',
      relatedRequestId: request._id,
    });
    emitSocket(`user:${lockedVolunteer.userId._id.toString()}`, 'assignment:new', {
      assignmentId: assignment._id,
      requestId: request._id,
    });
  }

  if (centerDoc?.ownerId) {
    await notificationService.send({
      userId: centerDoc.ownerId,
      title: `Incoming Resource Allocation (${request.referenceCode})`,
      message: `Request for ${request.peopleCount} person(s) (${request.category.replace('_', ' ')}) allocated to ${centerDoc.name}.`,
      type: 'inventory',
      relatedRequestId: request._id,
    });
    emitSocket(`center:${centerDoc._id.toString()}`, 'center:allocation', {
      requestId: request._id,
      centerId: centerDoc._id,
    });
  }

  await recordActivity({
    actor,
    action: 'REQUEST_ASSIGNED',
    entityType: 'request',
    entityId: request._id,
    summary: `Assigned ${request.referenceCode}${centerDoc ? ` to ${centerDoc.name}` : ''}${
      lockedVolunteer ? ` with volunteer ${lockedVolunteer.userId?.name}` : ''
    }.`,
    metadata: { centerId: centerDoc?._id, volunteerId: lockedVolunteer?._id, reservedCapacity },
  });

  emitSocket('role:admin', 'request:updated', { requestId: request._id, status: request.status });
  emitSocket(`user:${request.citizenId.toString()}`, 'request:updated', {
    requestId: request._id,
    status: request.status,
  });
  if (centerDoc) {
    emitSocket('public:resources', 'resource:updated', { centerId: centerDoc._id });
  }

  await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.assigned, {
    requestId: request._id.toString(),
    status: request.status,
    transitionSeq: request.statusTimeline.length,
    timestamp: new Date().toISOString(),
    centerId: centerDoc?._id?.toString() || null,
    volunteerId: lockedVolunteer?._id?.toString() || null,
  });

  return { request, assignment, center: centerDoc, volunteer: lockedVolunteer };
}

export async function processVolunteerAssignmentDecision({
  assignmentId,
  volunteerUser,
  action,
  reason = '',
  notes = '',
}) {
  const volunteerProfile = await VolunteerProfile.findOne({ userId: volunteerUser._id });
  if (!volunteerProfile) {
    throw new ApiError(404, 'Volunteer profile not found.');
  }

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment || assignment.volunteerId.toString() !== volunteerProfile._id.toString()) {
    throw new ApiError(404, 'Assignment not found for this volunteer.');
  }

  const request = await EmergencyRequest.findById(assignment.requestId);
  if (!request) {
    throw new ApiError(404, 'Associated emergency request not found.');
  }

  if (action === 'accept') {
    if (assignment.status !== 'pending') {
      throw new ApiError(400, `Cannot accept assignment in status '${assignment.status}'.`);
    }
    assignment.status = 'accepted';
    assignment.acceptedAt = new Date();
    if (notes) assignment.progressNotes = notes;
    await assignment.save();

    volunteerProfile.availabilityStatus = 'busy';
    volunteerProfile.lastActiveAt = new Date();
    await volunteerProfile.save();

    request.status = 'accepted';
    request.statusTimeline.push({
      status: 'accepted',
      actorId: volunteerUser._id,
      note: 'Volunteer accepted the assignment.',
    });
    await request.save();

    await notificationService.send({
      userId: request.citizenId,
      title: 'Volunteer Accepted Your Request',
      message: `${volunteerUser.name} has accepted your emergency request (${request.referenceCode}) and is preparing dispatch.`,
      type: 'status_update',
      relatedRequestId: request._id,
    });

    await recordActivity({
      actor: volunteerUser,
      action: 'ASSIGNMENT_ACCEPTED',
      entityType: 'assignment',
      entityId: assignment._id,
      summary: `${volunteerUser.name} accepted assignment for ${request.referenceCode}.`,
    });

    emitSocket('role:admin', 'request:updated', { requestId: request._id, status: request.status });
    emitSocket(`user:${request.citizenId.toString()}`, 'request:updated', {
      requestId: request._id,
      status: request.status,
    });
    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
      requestId: request._id.toString(),
      status: request.status,
      transitionSeq: request.statusTimeline.length,
      timestamp: new Date().toISOString(),
    });

    return { assignment, request, reassignedTo: null };
  }

  if (action === 'decline') {
    if (!['pending', 'accepted'].includes(assignment.status)) {
      throw new ApiError(400, 'Cannot decline an assignment already in progress or completed.');
    }

    assignment.status = 'declined';
    assignment.declineReason = reason || 'Volunteer unavailable';
    await assignment.save();

    volunteerProfile.availabilityStatus = 'available';
    volunteerProfile.activeAssignmentId = null;
    volunteerProfile.declinedCount += 1;
    await volunteerProfile.save();

    const declinedAssignments = await Assignment.find({
      requestId: request._id,
      status: 'declined',
    }).select('volunteerId');
    const excludedVolIds = declinedAssignments.map((a) => a.volunteerId);

    const center = assignment.centerId ? await ResourceCenter.findById(assignment.centerId) : null;
    const nextCandidate = await findBestAvailableVolunteer(request, center, excludedVolIds);

    let reassignedTo = null;
    if (nextCandidate) {
      const lockedNext = await VolunteerProfile.findOneAndUpdate(
        {
          _id: nextCandidate.volunteer._id,
          availabilityStatus: 'available',
          activeAssignmentId: null,
        },
        { $set: { availabilityStatus: 'assigned', lastActiveAt: new Date() } },
        { new: true }
      ).populate('userId', 'name email');

      if (lockedNext) {
        const newAssignment = await Assignment.create({
          requestId: request._id,
          volunteerId: lockedNext._id,
          centerId: assignment.centerId,
          assignedBy: assignment.assignedBy,
          status: 'pending',
          reservedCapacity: assignment.reservedCapacity,
          progressNotes: `Auto-reassigned after prior volunteer declined (${assignment.declineReason}).`,
        });

        lockedNext.activeAssignmentId = newAssignment._id;
        await lockedNext.save();

        request.assignedVolunteerId = lockedNext._id;
        request.status = 'assigned';
        request.statusTimeline.push({
          status: 'assigned',
          actorId: volunteerUser._id,
          note: `Declined by ${volunteerUser.name}; auto-reassigned to ${lockedNext.userId?.name || 'backup volunteer'}.`,
        });
        await request.save();

        reassignedTo = {
          assignmentId: newAssignment._id,
          volunteerName: lockedNext.userId?.name,
          distanceKm: nextCandidate.distanceKm,
        };

        await notificationService.send({
          userId: lockedNext.userId._id,
          title: `Reassigned ${request.urgency.toUpperCase()} Request (${request.referenceCode})`,
          message: `You have been automatically matched to assist ${request.peopleCount} person(s) near ${request.location.address}.`,
          type: 'assignment',
          relatedRequestId: request._id,
        });
        emitSocket(`user:${lockedNext.userId._id.toString()}`, 'assignment:new', {
          assignmentId: newAssignment._id,
          requestId: request._id,
        });
      }
    }

    if (!reassignedTo) {
      request.assignedVolunteerId = null;
      request.status = request.assignedCenterId ? 'matched' : 'submitted';
      request.statusTimeline.push({
        status: request.status,
        actorId: volunteerUser._id,
        note: `Declined by ${volunteerUser.name}; awaiting coordinator reassignment.`,
      });
      await request.save();

      const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
      await notificationService.sendMany(
        admins.map((a) => a._id),
        {
          title: `Reassignment Needed: ${request.referenceCode}`,
          message: `${volunteerUser.name} declined assignment and no backup volunteer was immediately available.`,
          type: 'escalation',
          relatedRequestId: request._id,
        }
      );
    }

    await recordActivity({
      actor: volunteerUser,
      action: 'ASSIGNMENT_DECLINED',
      entityType: 'assignment',
      entityId: assignment._id,
      summary: `${volunteerUser.name} declined ${request.referenceCode}${
        reassignedTo ? `; auto-reassigned to ${reassignedTo.volunteerName}` : '; awaiting coordinator reassignment'
      }.`,
    });

    emitSocket('role:admin', 'request:updated', { requestId: request._id, status: request.status });
    emitSocket(`user:${request.citizenId.toString()}`, 'request:updated', {
      requestId: request._id,
      status: request.status,
    });
    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
      requestId: request._id.toString(),
      status: request.status,
      transitionSeq: request.statusTimeline.length,
      timestamp: new Date().toISOString(),
    });

    return { assignment, request, reassignedTo };
  }

  if (action === 'start') {
    if (!['accepted', 'pending'].includes(assignment.status)) {
      throw new ApiError(400, 'Assignment must be accepted before starting.');
    }
    assignment.status = 'in_progress';
    assignment.acceptedAt = assignment.acceptedAt || new Date();
    assignment.startedAt = new Date();
    if (notes) assignment.progressNotes = notes;
    await assignment.save();

    volunteerProfile.availabilityStatus = 'busy';
    await volunteerProfile.save();

    request.status = 'in_progress';
    request.statusTimeline.push({
      status: 'in_progress',
      actorId: volunteerUser._id,
      note: notes || `Volunteer ${volunteerUser.name} started assistance.`,
    });
    await request.save();

    await notificationService.send({
      userId: request.citizenId,
      title: 'Assistance En Route / In Progress',
      message: `${volunteerUser.name} is actively carrying out assistance for ${request.referenceCode}.`,
      type: 'status_update',
      relatedRequestId: request._id,
    });

    await recordActivity({
      actor: volunteerUser,
      action: 'ASSISTANCE_IN_PROGRESS',
      entityType: 'request',
      entityId: request._id,
      summary: `${volunteerUser.name} marked ${request.referenceCode} as in progress.`,
    });

    emitSocket('role:admin', 'request:updated', { requestId: request._id, status: request.status });
    emitSocket(`user:${request.citizenId.toString()}`, 'request:updated', {
      requestId: request._id,
      status: request.status,
    });
    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
      requestId: request._id.toString(),
      status: request.status,
      transitionSeq: request.statusTimeline.length,
      timestamp: new Date().toISOString(),
    });

    return { assignment, request };
  }

  if (action === 'complete') {
    if (!['accepted', 'in_progress'].includes(assignment.status)) {
      throw new ApiError(400, 'Only accepted or in-progress assignments can be completed.');
    }

    assignment.status = 'completed';
    assignment.completedAt = new Date();
    if (notes) assignment.progressNotes = notes;
    await assignment.save();

    volunteerProfile.availabilityStatus = 'available';
    volunteerProfile.activeAssignmentId = null;
    volunteerProfile.completedCount += 1;
    volunteerProfile.lastActiveAt = new Date();
    await volunteerProfile.save();

    request.status = 'resolved';
    request.resolvedAt = new Date();
    request.resolvedBy = volunteerUser._id;
    request.resolutionNotes =
      notes || `Assistance completed and confirmed by volunteer ${volunteerUser.name}.`;
    request.statusTimeline.push({
      status: 'resolved',
      actorId: volunteerUser._id,
      note: request.resolutionNotes,
    });
    await request.save();

    await notificationService.send({
      userId: request.citizenId,
      title: 'Emergency Assistance Completed',
      message: `${volunteerUser.name} marked your request (${request.referenceCode}) as completed. Please confirm if you need anything else.`,
      type: 'status_update',
      relatedRequestId: request._id,
    });

    const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
    await notificationService.sendMany(
      admins.map((a) => a._id),
      {
        title: `Request Resolved: ${request.referenceCode}`,
        message: `${volunteerUser.name} completed assistance for ${request.referenceCode}.`,
        type: 'status_update',
        relatedRequestId: request._id,
      }
    );

    await recordActivity({
      actor: volunteerUser,
      action: 'ASSISTANCE_COMPLETED',
      entityType: 'request',
      entityId: request._id,
      summary: `${volunteerUser.name} completed assistance and resolved ${request.referenceCode}.`,
    });

    emitSocket('role:admin', 'request:updated', { requestId: request._id, status: request.status });
    emitSocket(`user:${request.citizenId.toString()}`, 'request:updated', {
      requestId: request._id,
      status: request.status,
    });

    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.resolved, {
      requestId: request._id.toString(),
      status: request.status,
      transitionSeq: request.statusTimeline.length,
      timestamp: new Date().toISOString(),
      volunteerId: volunteerProfile._id.toString(),
    });

    return { assignment, request };
  }

  throw new ApiError(400, `Unsupported volunteer action: ${action}`);
}

export async function processCenterAllocationDecision({
  centerId,
  requestId,
  providerUser,
  decision,
  reason = '',
}) {
  const center = await ResourceCenter.findById(centerId);
  if (!center) throw new ApiError(404, 'Resource center not found.');

  if (
    providerUser.role !== ROLES.ADMIN &&
    center.ownerId.toString() !== providerUser._id.toString()
  ) {
    throw new ApiError(403, 'You do not manage this resource center.');
  }

  const request = await EmergencyRequest.findById(requestId);
  if (!request || request.assignedCenterId?.toString() !== centerId.toString()) {
    throw new ApiError(404, 'No active allocation for this request at your center.');
  }

  if (decision === 'accept') {
    request.centerAllocationStatus = 'accepted';
    await request.save();

    await notificationService.send({
      userId: request.citizenId,
      title: 'Resource Center Confirmed Allocation',
      message: `${center.name} confirmed capacity for your request (${request.referenceCode}).`,
      type: 'status_update',
      relatedRequestId: request._id,
    });

    await recordActivity({
      actor: providerUser,
      action: 'CENTER_ALLOCATION_ACCEPTED',
      entityType: 'center',
      entityId: center._id,
      summary: `${center.name} confirmed allocation for ${request.referenceCode}.`,
    });

    emitSocket('role:admin', 'request:updated', { requestId: request._id });
    return { request, alternativeRecommended: null };
  }

  const previousRequest = await EmergencyRequest.findOneAndUpdate(
    {
      _id: request._id,
      assignedCenterId: center._id,
    },
    {
      $set: {
        centerAllocationStatus: 'rejected',
        assignedCenterId: null,
        reservedCapacity: {},
      },
    },
    { new: false }
  );

  if (!previousRequest) {
    throw new ApiError(409, 'This centre allocation has already been processed.');
  }

  const activeAssignment = await Assignment.findOne({
    requestId: request._id,
    centerId: center._id,
    status: { $in: ['pending', 'accepted', 'in_progress'] },
  });

  const reservedToRelease = hasReservedCapacity(previousRequest.reservedCapacity)
    ? previousRequest.reservedCapacity
    : activeAssignment?.reservedCapacity;

  if (hasReservedCapacity(reservedToRelease)) {
    await releaseCenterCapacity(center._id, reservedToRelease);
  }

  if (activeAssignment && hasReservedCapacity(activeAssignment.reservedCapacity)) {
    activeAssignment.reservedCapacity = {};
    await activeAssignment.save();
  }

  request.centerAllocationStatus = 'rejected';
  request.assignedCenterId = null;
  request.reservedCapacity = {};

  const rematch = await evaluateMatchesForRequest(request, {
    excludeCenterIds: [center._id],
  });

  if (rematch.recommended) {
    request.recommendedCenterId = rematch.recommended.centerId;
    request.matchScore = rematch.recommended.matchScore;
    request.matchExplanation = `Re-routed after ${center.name} declined (${reason || 'capacity change'}): ${rematch.recommended.reason}`;
    request.alternativeCenters = rematch.alternatives;
  }
  request.statusTimeline.push({
    status: request.status,
    actorId: providerUser._id,
    note: `${center.name} rejected allocation (${reason || 'capacity change'}); ${
      rematch.recommended
        ? `re-routed recommendation to ${rematch.recommended.centerName}.`
        : 'no alternative center available.'
    }`,
  });
  await request.save();

  const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
  await notificationService.sendMany(
    admins.map((a) => a._id),
    {
      title: `Alternative Center Recommended: ${request.referenceCode}`,
      message: `${center.name} rejected allocation (${reason || 'unavailable'}). ${
        rematch.recommended
          ? `Frostline recommends ${rematch.recommended.centerName} (Score ${rematch.recommended.matchScore}).`
          : 'Manual intervention required.'
      }`,
      type: 'match',
      relatedRequestId: request._id,
    }
  );

  await recordActivity({
    actor: providerUser,
    action: 'CENTER_ALLOCATION_REJECTED',
    entityType: 'center',
    entityId: center._id,
    summary: `${center.name} rejected ${request.referenceCode}; ${
      rematch.recommended
        ? `alternative ${rematch.recommended.centerName} recommended`
        : 'no alternative matched'
    }.`,
  });

  emitSocket('role:admin', 'request:updated', { requestId: request._id });
  emitSocket('public:resources', 'resource:updated', { centerId: center._id });

  return { request, alternativeRecommended: rematch.recommended };
}

export async function runCriticalEscalationSweep(actor = null) {
  const cutoff = new Date(Date.now() - env.criticalEscalationMinutes * 60 * 1000);
  const candidates = await EmergencyRequest.find({
    urgency: 'critical',
    status: { $in: ['submitted', 'matched', 'assigned'] },
    createdAt: { $lte: cutoff },
    escalatedAt: null,
  });

  if (candidates.length === 0) return [];

  const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
  const escalated = [];

  for (const reqDoc of candidates) {
    reqDoc.status = 'escalated';
    reqDoc.escalatedAt = new Date();
    reqDoc.escalationReason = `Unresolved critical request exceeded ${env.criticalEscalationMinutes}-minute SLA.`;
    reqDoc.statusTimeline.push({
      status: 'escalated',
      actorId: actor?._id || null,
      note: reqDoc.escalationReason,
    });
    await reqDoc.save();
    await eventBusService.publishApplicationEvent(APPLICATION_EVENTS.statusUpdated, {
      requestId: reqDoc._id.toString(),
      status: reqDoc.status,
      transitionSeq: reqDoc.statusTimeline.length,
      timestamp: new Date().toISOString(),
    });
    escalated.push(reqDoc);

    await notificationService.sendMany(
      admins.map((a) => a._id),
      {
        title: `ESCALATED CRITICAL REQUEST: ${reqDoc.referenceCode}`,
        message: `Critical ${reqDoc.category.replace('_', ' ')} request at ${reqDoc.location.address} requires immediate coordinator intervention.`,
        type: 'escalation',
        relatedRequestId: reqDoc._id,
      }
    );

    await recordActivity({
      actor,
      actorRole: actor ? actor.role : 'system',
      actorName: actor ? actor.name : 'Frostline Escalation Monitor',
      action: 'REQUEST_ESCALATED',
      entityType: 'request',
      entityId: reqDoc._id,
      summary: `Escalated critical request ${reqDoc.referenceCode} after SLA threshold.`,
    });

    emitSocket('role:admin', 'request:escalated', {
      requestId: reqDoc._id,
      referenceCode: reqDoc.referenceCode,
    });
  }

  return escalated;
}

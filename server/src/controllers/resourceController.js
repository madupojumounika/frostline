import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { Assignment } from '../models/Assignment.js';
import { ROLES, OUTDATED_HOURS_THRESHOLD } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { calculateDistanceKm } from '../utils/geo.js';
import { processCenterAllocationDecision } from '../services/coordinationService.js';
import { recordActivity } from '../services/auditService.js';

function enrichCenterWithFreshness(center, inventory) {
  const updatedAt = inventory?.lastUpdatedAt || center.lastUpdatedAt;
  const hoursSinceUpdate = updatedAt
    ? (Date.now() - new Date(updatedAt).getTime()) / (1000 * 60 * 60)
    : 999;

  const isOutdated = hoursSinceUpdate > OUTDATED_HOURS_THRESHOLD;
  const effectiveVerification =
    center.verificationStatus === 'verified' && isOutdated
      ? 'outdated'
      : center.verificationStatus;

  return {
    ...center,
    inventory: inventory || null,
    effectiveVerification,
    isOutdated,
    hoursSinceUpdate: Number(hoursSinceUpdate.toFixed(1)),
  };
}

export const listResourceCenters = asyncHandler(async (req, res) => {
  const { city, region, status, verification, lat, lng, includeUnapproved } = req.query;

  const filter = {};
  if (req.user?.role === ROLES.PROVIDER && req.query.mine === 'true') {
    filter.ownerId = req.user._id;
  } else if (!(req.user?.role === ROLES.ADMIN && includeUnapproved === 'true')) {
    filter.isApprovedByAdmin = true;
  }

  if (city && city !== 'all') filter.city = city;
  if (region && region !== 'all') filter.region = region;
  if (status && status !== 'all') filter.operatingStatus = status;
  if (verification && verification !== 'all') filter.verificationStatus = verification;

  const centers = await ResourceCenter.find(filter).sort({ updatedAt: -1 }).lean();
  const inventories = await ResourceInventory.find({
    centerId: { $in: centers.map((c) => c._id) },
  }).lean();
  const invMap = new Map(inventories.map((inv) => [inv.centerId.toString(), inv]));

  const hasCoords = lat !== undefined && lng !== undefined && !Number.isNaN(Number(lat));
  const origin = hasCoords ? [Number(lng), Number(lat)] : null;

  const enriched = centers.map((center) => {
    const item = enrichCenterWithFreshness(center, invMap.get(center._id.toString()));
    if (origin) {
      item.distanceKm = calculateDistanceKm(origin, center.location?.coordinates);
    }
    return item;
  });

  if (origin) {
    enriched.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  res.json({
    success: true,
    data: enriched,
  });
});

export const getResourceCenterById = asyncHandler(async (req, res) => {
  const center = await ResourceCenter.findById(req.params.id).lean();
  if (!center) throw new ApiError(404, 'Resource center not found.');

  const isOwnerOrAdmin =
    req.user &&
    (req.user.role === ROLES.ADMIN || center.ownerId.toString() === req.user._id.toString());

  if (!center.isApprovedByAdmin && !isOwnerOrAdmin) {
    throw new ApiError(404, 'Resource center not found.');
  }

  const inventory = await ResourceInventory.findOne({ centerId: center._id }).lean();
  const enriched = enrichCenterWithFreshness(center, inventory);

  res.json({
    success: true,
    center: enriched,
  });
});

export const createResourceCenter = asyncHandler(async (req, res) => {
  const {
    name,
    centerType,
    description,
    address,
    city,
    region,
    lat,
    lng,
    operatingStatus,
    contactPhone,
    contactEmail,
    operatingHours,
    amenities,
    supportedCategories,
    inventory,
  } = req.body;

  const isAdmin = req.user.role === ROLES.ADMIN;

  const center = await ResourceCenter.create({
    ownerId: req.user._id,
    name,
    centerType,
    description,
    address,
    city,
    region,
    location: {
      type: 'Point',
      coordinates: [lng, lat],
    },
    operatingStatus,
    verificationStatus: isAdmin ? 'verified' : 'unverified',
    isApprovedByAdmin: isAdmin,
    contactPhone,
    contactEmail,
    operatingHours,
    amenities,
    supportedCategories: supportedCategories || [
      'emergency_shelter',
      'blankets',
      'warm_clothing',
      'food_water',
    ],
    lastVerifiedAt: isAdmin ? new Date() : null,
    lastUpdatedAt: new Date(),
    verifiedBy: isAdmin ? req.user._id : null,
  });

  const invDoc = await ResourceInventory.create({
    centerId: center._id,
    ...(inventory || {}),
    lastUpdatedAt: new Date(),
    updatedBy: req.user._id,
  });

  await recordActivity({
    actor: req.user,
    action: 'CENTER_CREATED',
    entityType: 'center',
    entityId: center._id,
    summary: `Registered resource center "${center.name}" in ${city}.`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('role:admin').emit('resource:created', { centerId: center._id, name: center.name });
  }

  res.status(201).json({
    success: true,
    center,
    inventory: invDoc,
  });
});

export const updateResourceCenter = asyncHandler(async (req, res) => {
  const center = await ResourceCenter.findById(req.params.id);
  if (!center) throw new ApiError(404, 'Resource center not found.');

  if (
    req.user.role !== ROLES.ADMIN &&
    center.ownerId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to update this resource center.');
  }

  const updates = { ...req.body, lastUpdatedAt: new Date() };
  if (req.body.lat !== undefined && req.body.lng !== undefined) {
    updates.location = {
      type: 'Point',
      coordinates: [req.body.lng, req.body.lat],
    };
    delete updates.lat;
    delete updates.lng;
  }

  const updated = await ResourceCenter.findByIdAndUpdate(center._id, updates, {
    new: true,
    runValidators: true,
  });

  await recordActivity({
    actor: req.user,
    action: 'CENTER_UPDATED',
    entityType: 'center',
    entityId: center._id,
    summary: `Updated details/status for ${updated.name} (status: ${updated.operatingStatus}).`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('public:resources').emit('resource:updated', { centerId: updated._id });
    io.to('role:admin').emit('resource:updated', { centerId: updated._id });
  }

  res.json({
    success: true,
    center: updated,
  });
});

export const updateCenterInventory = asyncHandler(async (req, res) => {
  const center = await ResourceCenter.findById(req.params.id);
  if (!center) throw new ApiError(404, 'Resource center not found.');

  if (
    req.user.role !== ROLES.ADMIN &&
    center.ownerId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to update inventory for this center.');
  }

  const { operatingStatus, ...stockUpdates } = req.body;
  const now = new Date();

  const inventory = await ResourceInventory.findOneAndUpdate(
    { centerId: center._id },
    {
      $set: {
        ...stockUpdates,
        lastUpdatedAt: now,
        updatedBy: req.user._id,
      },
    },
    { new: true, upsert: true }
  );

  center.lastUpdatedAt = now;
  if (operatingStatus) {
    center.operatingStatus = operatingStatus;
  } else if (inventory.bedsTotal > 0 && inventory.bedsAvailable === 0) {
    center.operatingStatus = 'full';
  }
  await center.save();

  await recordActivity({
    actor: req.user,
    action: 'INVENTORY_UPDATED',
    entityType: 'inventory',
    entityId: center._id,
    summary: `Updated inventory for ${center.name}: ${inventory.bedsAvailable} beds, ${inventory.blanketsAvailable} blankets, ${inventory.foodPacksAvailable} food packs.`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('public:resources').emit('resource:updated', { centerId: center._id });
    io.to('role:admin').emit('resource:updated', { centerId: center._id });
  }

  res.json({
    success: true,
    center,
    inventory,
  });
});

export const verifyResourceCenter = asyncHandler(async (req, res) => {
  const { verificationStatus, isApprovedByAdmin } = req.body;
  const center = await ResourceCenter.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        verificationStatus,
        isApprovedByAdmin,
        verifiedBy: req.user._id,
        lastVerifiedAt: verificationStatus === 'verified' ? new Date() : null,
      },
    },
    { new: true }
  );

  if (!center) throw new ApiError(404, 'Resource center not found.');

  await recordActivity({
    actor: req.user,
    action: 'CENTER_VERIFICATION_UPDATED',
    entityType: 'center',
    entityId: center._id,
    summary: `${center.name} marked as ${verificationStatus} (approved: ${isApprovedByAdmin}).`,
  });

  const io = req.app.get('io');
  if (io) {
    io.to('public:resources').emit('resource:updated', { centerId: center._id });
    io.to('role:admin').emit('resource:updated', { centerId: center._id });
  }

  res.json({
    success: true,
    center,
  });
});

export const getCenterIncomingRequests = asyncHandler(async (req, res) => {
  const center = await ResourceCenter.findById(req.params.id);
  if (!center) throw new ApiError(404, 'Resource center not found.');

  if (
    req.user.role !== ROLES.ADMIN &&
    center.ownerId.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Not authorized to inspect incoming allocations for this center.');
  }

  const [requests, allocations] = await Promise.all([
    EmergencyRequest.find({
      $or: [{ assignedCenterId: center._id }, { recommendedCenterId: center._id }],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate({
        path: 'assignedVolunteerId',
        select: 'availabilityStatus vehicleType userId',
        populate: { path: 'userId', select: 'name phone' },
      })
      .lean(),
    Assignment.find({ centerId: center._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .populate('requestId', 'referenceCode category peopleCount urgency status')
      .lean(),
  ]);

  res.json({
    success: true,
    requests,
    allocationHistory: allocations,
  });
});

export const decideCenterAllocation = asyncHandler(async (req, res) => {
  const { decision, reason } = req.body;
  const result = await processCenterAllocationDecision({
    centerId: req.params.id,
    requestId: req.params.requestId,
    providerUser: req.user,
    decision,
    reason,
  });

  res.json({
    success: true,
    ...result,
  });
});

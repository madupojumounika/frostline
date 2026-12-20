import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { enrichCenterWithFreshness } from '../utils/centerFreshness.js';
import { runCriticalEscalationSweep } from '../services/coordinationService.js';

export const getAdminOverview = asyncHandler(async (req, res) => {
  const [
    totalActive,
    criticalRequests,
    resolvedRequests,
    pendingAssignments,
    availableCenters,
    availableVolunteers,
    inventories,
    centers,
    volunteers,
    recentLogs,
  ] = await Promise.all([
    EmergencyRequest.countDocuments({
      status: { $in: ['submitted', 'matched', 'assigned', 'accepted', 'in_progress', 'escalated'] },
    }),
    EmergencyRequest.countDocuments({
      urgency: 'critical',
      status: { $nin: ['resolved', 'cancelled'] },
    }),
    EmergencyRequest.countDocuments({ status: 'resolved' }),
    EmergencyRequest.countDocuments({
      status: { $in: ['submitted', 'matched', 'escalated'] },
    }),
    ResourceCenter.countDocuments({
      isApprovedByAdmin: true,
      operatingStatus: { $in: ['open', 'limited'] },
    }),
    VolunteerProfile.countDocuments({
      availabilityStatus: 'available',
      activeAssignmentId: null,
    }),
    ResourceInventory.find({}).populate('centerId', 'name operatingStatus city').lean(),
    ResourceCenter.find({}).sort({ createdAt: -1 }).lean(),
    VolunteerProfile.find({})
      .populate('userId', 'name email phone city region isActive')
      .sort({ completedCount: -1 })
      .lean(),
    ActivityLog.find({}).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const lowStockItems = inventories.filter(
    (inv) =>
      inv.centerId &&
      inv.centerId.operatingStatus !== 'closed' &&
      ((inv.bedsTotal > 0 && inv.bedsAvailable <= Math.max(3, Math.floor(inv.bedsTotal * 0.15))) ||
        inv.blanketsAvailable <= inv.lowStockThreshold ||
        inv.foodPacksAvailable <= inv.lowStockThreshold)
  );

  const invMap = new Map(inventories.map((inv) => [inv.centerId?._id?.toString(), inv]));
  const enrichedCenters = centers.map((c) =>
    enrichCenterWithFreshness(c, invMap.get(c._id.toString()) || null)
  );

  res.json({
    success: true,
    metrics: {
      totalActiveRequests: totalActive,
      criticalRequests,
      resolvedRequests,
      availableWarmingCenters: availableCenters,
      availableVolunteers,
      lowStockResources: lowStockItems.length,
      pendingAssignments,
      unresolvedRequests: totalActive,
    },
    lowStockCenters: lowStockItems,
    centers: enrichedCenters,
    volunteers,
    recentLogs,
  });
});

export const triggerEscalationSweep = asyncHandler(async (req, res) => {
  const escalated = await runCriticalEscalationSweep(req.user);
  res.json({
    success: true,
    escalatedCount: escalated.length,
    escalated,
  });
});

export const getActivityLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Number(req.query.limit) || 40);
  const logs = await ActivityLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();
  res.json({
    success: true,
    data: logs,
  });
});

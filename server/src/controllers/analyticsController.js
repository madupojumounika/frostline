import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAnalyticsSummary = asyncHandler(async (req, res) => {
  const { region = 'all', days = '30' } = req.query;
  const daysNum = Math.min(180, Math.max(1, Number(days) || 30));
  const sinceDate = new Date(Date.now() - daysNum * 24 * 60 * 60 * 1000);

  const baseFilter = { createdAt: { $gte: sinceDate } };
  if (region && region !== 'all') {
    baseFilter['location.region'] = region;
  }

  const [requests, centers, inventories, volunteers] = await Promise.all([
    EmergencyRequest.find(baseFilter).lean(),
    ResourceCenter.find(region !== 'all' ? { region } : {}).lean(),
    ResourceInventory.find({}).populate('centerId', 'name region').lean(),
    VolunteerProfile.find(region !== 'all' ? { region } : {})
      .populate('userId', 'name')
      .lean(),
  ]);

  const received = requests.length;
  const resolvedList = requests.filter((r) => r.status === 'resolved');
  const resolved = resolvedList.length;
  const pending = requests.filter((r) => !['resolved', 'cancelled'].includes(r.status)).length;

  let avgResolutionMinutes = 0;
  if (resolvedList.length > 0) {
    const totalMs = resolvedList.reduce((sum, r) => {
      const end = r.resolvedAt ? new Date(r.resolvedAt).getTime() : new Date(r.updatedAt).getTime();
      const start = new Date(r.createdAt).getTime();
      return sum + Math.max(60000, end - start);
    }, 0);
    avgResolutionMinutes = Math.round(totalMs / resolvedList.length / 60000);
  }

  const categoryMap = new Map();
  for (const r of requests) {
    categoryMap.set(r.category, (categoryMap.get(r.category) || 0) + 1);
  }
  const requestsByCategory = Array.from(categoryMap.entries()).map(([category, count]) => ({
    category,
    label: category.replace(/_/g, ' '),
    count,
  }));

  const regionMap = new Map();
  for (const r of requests) {
    const reg = r.location?.region || 'Unspecified';
    if (!regionMap.has(reg)) {
      regionMap.set(reg, { region: reg, total: 0, resolved: 0, critical: 0 });
    }
    const entry = regionMap.get(reg);
    entry.total += 1;
    if (r.status === 'resolved') entry.resolved += 1;
    if (r.urgency === 'critical') entry.critical += 1;
  }
  const regionalDistribution = Array.from(regionMap.values());

  const dayMap = new Map();
  for (const r of requests) {
    const dayKey = new Date(r.createdAt).toISOString().slice(0, 10);
    if (!dayMap.has(dayKey)) {
      dayMap.set(dayKey, { date: dayKey, received: 0, resolved: 0 });
    }
    const d = dayMap.get(dayKey);
    d.received += 1;
    if (r.status === 'resolved') d.resolved += 1;
  }
  const dailyTrend = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const centerIdsSet = new Set(centers.map((c) => c._id.toString()));
  const filteredInvs = inventories.filter((inv) =>
    inv.centerId ? centerIdsSet.has(inv.centerId._id.toString()) : false
  );
  const resourceDistribution = filteredInvs.map((inv) => ({
    centerName: inv.centerId?.name || 'Center',
    bedsAvailable: inv.bedsAvailable,
    blanketsAvailable: inv.blanketsAvailable,
    foodPacksAvailable: inv.foodPacksAvailable,
  }));

  const volunteerParticipation = volunteers
    .map((v) => ({
      name: v.userId?.name || 'Volunteer',
      completed: v.completedCount,
      status: v.availabilityStatus,
      region: v.region,
    }))
    .sort((a, b) => b.completed - a.completed);

  const hasSimulatedRecords =
    requests.some((r) => r.isSimulated) || centers.some((c) => c.isSimulated);

  res.json({
    success: true,
    isDemoDataPresent: hasSimulatedRecords,
    summary: {
      requestsReceived: received,
      requestsResolved: resolved,
      pendingRequests: pending,
      avgResolutionMinutes,
      activeVolunteers: volunteers.filter((v) => v.availabilityStatus !== 'offline').length,
      totalCenters: centers.length,
    },
    requestsByCategory,
    regionalDistribution,
    dailyTrend,
    resourceDistribution,
    volunteerParticipation,
  });
});

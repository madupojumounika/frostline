import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { enrichCenterWithFreshness } from '../utils/centerFreshness.js';

export const getPublicNetworkOverview = asyncHandler(async (req, res) => {
  const [centers, inventories, activeRequests, availableVolunteersCount] = await Promise.all([
    ResourceCenter.find({ isApprovedByAdmin: true })
      .select(
        'name centerType address city region location operatingStatus verificationStatus isSimulated operatingHours amenities supportedCategories lastVerifiedAt lastUpdatedAt'
      )
      .lean(),
    ResourceInventory.find({})
      .select(
        'centerId bedsTotal bedsAvailable blanketsAvailable clothingAvailable foodPacksAvailable waterUnitsAvailable heatingUnitsAvailable medicalKitsAvailable lastUpdatedAt'
      )
      .lean(),
    EmergencyRequest.find({
      status: { $nin: ['resolved', 'cancelled'] },
    })
      .select('category urgency status location.coordinates location.city location.region createdAt isSimulated')
      .lean(),
    VolunteerProfile.countDocuments({ availabilityStatus: { $in: ['available', 'assigned', 'busy'] } }),
  ]);

  const invMap = new Map(inventories.map((i) => [i.centerId.toString(), i]));
  const publicCenters = centers.map((c) =>
    enrichCenterWithFreshness(c, invMap.get(c._id.toString()) || null)
  );

  const anonymizedDemandZones = activeRequests.map((r) => ({
    id: r._id,
    category: r.category,
    urgency: r.urgency,
    status: r.status,
    city: r.location?.city,
    region: r.location?.region,
    isSimulated: r.isSimulated,
    approximateCoordinates: r.location?.coordinates
      ? [
          Number((r.location.coordinates[0] + 0.0025).toFixed(3)),
          Number((r.location.coordinates[1] - 0.002).toFixed(3)),
        ]
      : null,
  }));

  res.json({
    success: true,
    isSimulatedDataset: publicCenters.some((c) => c.isSimulated),
    stats: {
      verifiedCenters: publicCenters.filter((c) => c.effectiveVerification === 'verified').length,
      openBeds: publicCenters.reduce((acc, c) => acc + (c.inventory?.bedsAvailable || 0), 0),
      activeVolunteers: availableVolunteersCount,
      activeDemandClusters: anonymizedDemandZones.length,
    },
    centers: publicCenters,
    anonymizedDemandZones,
  });
});

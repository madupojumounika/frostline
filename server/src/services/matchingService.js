import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { calculateDistanceKm } from '../utils/geo.js';
import { OUTDATED_HOURS_THRESHOLD } from '../config/constants.js';

function getCategorySuitability(category, center) {
  const supports = center.supportedCategories || [];
  const exactMatch = supports.includes(category);

  const typeBoostMap = {
    emergency_shelter: ['overnight_shelter', 'warming_center', 'community_hall'],
    medical_assistance: ['medical_post', 'warming_center'],
    blankets: ['supply_hub', 'warming_center', 'overnight_shelter', 'community_hall'],
    warm_clothing: ['supply_hub', 'warming_center', 'community_hall'],
    food_water: ['supply_hub', 'warming_center', 'overnight_shelter', 'community_hall'],
    heating_assistance: ['warming_center', 'community_hall', 'supply_hub'],
    other: ['warming_center', 'community_hall', 'supply_hub'],
  };

  const preferredTypes = typeBoostMap[category] || [];
  const typeMatch = preferredTypes.includes(center.centerType);

  if (exactMatch && typeMatch) return 14;
  if (exactMatch || typeMatch) return 10;
  return 4;
}

function evaluateCapacityFit(request, center, inventory) {
  const people = Math.max(1, request.peopleCount || 1);
  const supplies = request.requiredSupplies || {};
  const category = request.category;

  if (!inventory || center.operatingStatus === 'closed' || center.operatingStatus === 'full') {
    return {
      hasRequiredCapacity: false,
      capacityScore: 0,
      primaryAvailableCount: 0,
      capacitySummary:
        center.operatingStatus === 'full'
          ? 'Currently at full capacity'
          : 'Centre is currently closed or lacks inventory records',
    };
  }

  let hasRequiredCapacity = true;
  let capacityRatio = 1;
  let primaryAvailableCount = inventory.bedsAvailable;
  const unmet = [];

  if (category === 'emergency_shelter') {
    primaryAvailableCount = inventory.bedsAvailable;
    if (inventory.bedsAvailable < people) {
      hasRequiredCapacity = false;
      unmet.push(`needs ${people} beds (${inventory.bedsAvailable} available)`);
    } else {
      capacityRatio = Math.min(1.5, inventory.bedsAvailable / people);
    }
  } else if (category === 'blankets') {
    const needed = Math.max(people, supplies.blankets || 0);
    primaryAvailableCount = inventory.blanketsAvailable;
    if (inventory.blanketsAvailable < needed) {
      hasRequiredCapacity = false;
      unmet.push(`needs ${needed} blankets (${inventory.blanketsAvailable} available)`);
    } else {
      capacityRatio = Math.min(1.5, inventory.blanketsAvailable / needed);
    }
  } else if (category === 'warm_clothing') {
    const needed = Math.max(people, supplies.warmClothing || 0);
    primaryAvailableCount = inventory.clothingAvailable;
    if (inventory.clothingAvailable < needed) {
      hasRequiredCapacity = false;
      unmet.push(`needs ${needed} warm clothing kits (${inventory.clothingAvailable} available)`);
    } else {
      capacityRatio = Math.min(1.5, inventory.clothingAvailable / needed);
    }
  } else if (category === 'food_water') {
    const neededFood = Math.max(people, supplies.foodPacks || 0);
    primaryAvailableCount = inventory.foodPacksAvailable;
    if (inventory.foodPacksAvailable < neededFood || inventory.waterUnitsAvailable < people) {
      hasRequiredCapacity = false;
      unmet.push(`insufficient food/water packs (${inventory.foodPacksAvailable} food, ${inventory.waterUnitsAvailable} water)`);
    } else {
      capacityRatio = Math.min(1.5, inventory.foodPacksAvailable / neededFood);
    }
  } else if (category === 'heating_assistance') {
    const neededHeat = Math.max(1, supplies.heatingUnits || 1);
    primaryAvailableCount = inventory.heatingUnitsAvailable + inventory.bedsAvailable;
    if (inventory.heatingUnitsAvailable < neededHeat && inventory.bedsAvailable < people) {
      hasRequiredCapacity = false;
      unmet.push('no heating units or warming seats available');
    }
  } else if (category === 'medical_assistance') {
    const neededMed = Math.max(1, supplies.medicalKits || 1);
    primaryAvailableCount = inventory.medicalKitsAvailable;
    if (inventory.medicalKitsAvailable < neededMed) {
      hasRequiredCapacity = false;
      unmet.push('medical kits unavailable');
    }
  } else {
    primaryAvailableCount =
      inventory.bedsAvailable + inventory.blanketsAvailable + inventory.foodPacksAvailable;
    if (primaryAvailableCount <= 0) {
      hasRequiredCapacity = false;
      unmet.push('no active relief stock available');
    }
  }

  if (supplies.blankets > 0 && inventory.blanketsAvailable < supplies.blankets) {
    hasRequiredCapacity = false;
    unmet.push(`blankets short (${inventory.blanketsAvailable}/${supplies.blankets})`);
  }
  if (supplies.foodPacks > 0 && inventory.foodPacksAvailable < supplies.foodPacks) {
    hasRequiredCapacity = false;
    unmet.push(`food packs short (${inventory.foodPacksAvailable}/${supplies.foodPacks})`);
  }

  if (!hasRequiredCapacity) {
    return {
      hasRequiredCapacity: false,
      capacityScore: 2,
      primaryAvailableCount,
      capacitySummary: unmet.join('; '),
    };
  }

  const baseScore = center.operatingStatus === 'limited' ? 22 : 28;
  const headroomBonus = Math.min(4, Math.round((capacityRatio - 1) * 8));
  return {
    hasRequiredCapacity: true,
    capacityScore: Math.min(32, baseScore + headroomBonus),
    primaryAvailableCount,
    capacitySummary: `${primaryAvailableCount} primary units/beds available`,
  };
}

function getFreshnessScore(lastUpdatedAt) {
  if (!lastUpdatedAt) return { score: 1, hoursAgo: 999, isStale: true };
  const hoursAgo = (Date.now() - new Date(lastUpdatedAt).getTime()) / (1000 * 60 * 60);
  if (hoursAgo <= 2) return { score: 8, hoursAgo, isStale: false };
  if (hoursAgo <= 6) return { score: 6, hoursAgo, isStale: false };
  if (hoursAgo <= OUTDATED_HOURS_THRESHOLD) return { score: 4, hoursAgo, isStale: false };
  return { score: 1, hoursAgo, isStale: true };
}

function getVerificationScore(center, isStale) {
  if (center.verificationStatus === 'verified' && !isStale) return 16;
  if (center.verificationStatus === 'verified' && isStale) return 10;
  if (center.verificationStatus === 'unverified') return 6;
  return 2;
}

export async function evaluateMatchesForRequest(request, options = {}) {
  const { excludeCenterIds = [], maxRadiusKm = 45 } = options;
  const excludedSet = new Set(excludeCenterIds.map((id) => id.toString()));

  const centers = await ResourceCenter.find({
    isApprovedByAdmin: true,
    operatingStatus: { $ne: 'closed' },
  }).lean();

  const centerIds = centers.map((c) => c._id);
  const inventories = await ResourceInventory.find({ centerId: { $in: centerIds } }).lean();
  const inventoryMap = new Map(inventories.map((inv) => [inv.centerId.toString(), inv]));

  const availableVolunteers = await VolunteerProfile.find({
    availabilityStatus: 'available',
    activeAssignmentId: null,
  })
    .select('currentLocation maxDistanceKm')
    .lean();

  const reqCoords = request.location?.coordinates || [-93.265, 44.9778];
  const urgencyMultiplier =
    request.urgency === 'critical' ? 1.15 : request.urgency === 'high' ? 1.05 : 1.0;

  const scoredCandidates = [];

  for (const center of centers) {
    if (excludedSet.has(center._id.toString())) continue;

    const inventory = inventoryMap.get(center._id.toString());
    const distanceKm = calculateDistanceKm(reqCoords, center.location?.coordinates);
    if (distanceKm > maxRadiusKm) continue;

    const capacityEval = evaluateCapacityFit(request, center, inventory);
    const freshness = getFreshnessScore(inventory?.lastUpdatedAt || center.lastUpdatedAt);
    const effectiveVerification = freshness.isStale
      ? center.verificationStatus === 'verified'
        ? 'outdated'
        : center.verificationStatus
      : center.verificationStatus;

    const verificationScore = getVerificationScore(center, freshness.isStale);
    const suitabilityScore = getCategorySuitability(request.category, center);

    const rawDistanceScore = Math.max(0, 24 * (1 - distanceKm / maxRadiusKm));
    const distanceScore = Math.min(24, Math.round(rawDistanceScore * urgencyMultiplier));

    const nearbyVolunteerCount = availableVolunteers.filter((vol) => {
      const distToReq = calculateDistanceKm(reqCoords, vol.currentLocation?.coordinates);
      const distToCenter = calculateDistanceKm(
        center.location?.coordinates,
        vol.currentLocation?.coordinates
      );
      return distToReq <= (vol.maxDistanceKm || 20) && distToCenter <= 25;
    }).length;
    const volunteerScore = Math.min(6, nearbyVolunteerCount * 2);

    const totalScore = Math.min(
      100,
      Math.round(
        capacityEval.capacityScore +
          distanceScore +
          verificationScore +
          suitabilityScore +
          freshness.score +
          volunteerScore
      )
    );

    const reasonParts = [];
    if (capacityEval.hasRequiredCapacity) {
      reasonParts.push(`has available capacity (${capacityEval.capacitySummary})`);
    } else {
      reasonParts.push(`insufficient capacity (${capacityEval.capacitySummary})`);
    }
    reasonParts.push(
      effectiveVerification === 'verified'
        ? 'verified live stock'
        : effectiveVerification === 'outdated'
        ? 'inventory update overdue (>12h) — live availability unconfirmed'
        : 'unverified listing — live availability unconfirmed'
    );
    reasonParts.push(`${distanceKm} km away`);
    if (nearbyVolunteerCount > 0) {
      reasonParts.push(`${nearbyVolunteerCount} available volunteer(s) nearby`);
    }

    const reason = capacityEval.hasRequiredCapacity
      ? `Recommended because ${center.name} ${reasonParts.join(', ')}.`
      : `Not prioritized: ${center.name} ${reasonParts.join(', ')}.`;

    scoredCandidates.push({
      centerId: center._id,
      centerName: center.name,
      centerType: center.centerType,
      address: center.address,
      city: center.city,
      region: center.region,
      operatingStatus: center.operatingStatus,
      verificationStatus: effectiveVerification,
      isOutdated: freshness.isStale,
      isSimulated: center.isSimulated,
      coordinates: center.location?.coordinates,
      hasRequiredCapacity: capacityEval.hasRequiredCapacity,
      availableCapacity: capacityEval.primaryAvailableCount,
      distanceKm,
      matchScore: capacityEval.hasRequiredCapacity ? totalScore : Math.min(35, totalScore),
      nearbyVolunteerCount,
      lastUpdatedAt: inventory?.lastUpdatedAt || center.lastUpdatedAt,
      reason,
      scoreBreakdown: {
        capacity: capacityEval.capacityScore,
        distance: distanceScore,
        verification: verificationScore,
        suitability: suitabilityScore,
        freshness: freshness.score,
        volunteerCoverage: volunteerScore,
      },
    });
  }

  scoredCandidates.sort((a, b) => {
    if (a.hasRequiredCapacity !== b.hasRequiredCapacity) {
      return a.hasRequiredCapacity ? -1 : 1;
    }
    if (b.matchScore !== a.matchScore) {
      return b.matchScore - a.matchScore;
    }
    return a.distanceKm - b.distanceKm;
  });

  const eligible = scoredCandidates.filter((c) => c.hasRequiredCapacity);
  const recommended = eligible[0] || null;
  const alternatives = scoredCandidates
    .filter((c) => !recommended || c.centerId.toString() !== recommended.centerId.toString())
    .slice(0, 3);

  return {
    recommended,
    alternatives,
    evaluatedCount: scoredCandidates.length,
    eligibleCount: eligible.length,
  };
}

export async function findBestAvailableVolunteer(request, center = null, excludeVolunteerIds = []) {
  const excludedSet = new Set(excludeVolunteerIds.map((id) => id.toString()));
  const volunteers = await VolunteerProfile.find({
    availabilityStatus: 'available',
    activeAssignmentId: null,
  })
    .populate('userId', 'name email phone isActive')
    .lean();

  const reqCoords = request.location?.coordinates || [-93.265, 44.9778];
  const centerCoords = center?.location?.coordinates || reqCoords;

  const ranked = volunteers
    .filter((v) => v.userId?.isActive !== false && !excludedSet.has(v._id.toString()))
    .map((v) => {
      const distToReq = calculateDistanceKm(reqCoords, v.currentLocation?.coordinates);
      const distToCenter = calculateDistanceKm(centerCoords, v.currentLocation?.coordinates);
      const totalTravelKm = Number((distToReq + distToCenter * 0.5).toFixed(2));
      const withinRange = distToReq <= (v.maxDistanceKm || 20);
      return {
        volunteer: v,
        distanceKm: distToReq,
        totalTravelKm,
        withinRange,
      };
    })
    .sort((a, b) => {
      if (a.withinRange !== b.withinRange) return a.withinRange ? -1 : 1;
      return a.totalTravelKm - b.totalTravelKm;
    });

  return ranked[0] || null;
}

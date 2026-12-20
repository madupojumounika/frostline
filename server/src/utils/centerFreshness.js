import { OUTDATED_HOURS_THRESHOLD } from '../config/constants.js';

export function getCenterFreshness(center, inventory = null) {
  const updatedAt = inventory?.lastUpdatedAt || center?.lastUpdatedAt;
  const hoursSinceUpdate = updatedAt
    ? (Date.now() - new Date(updatedAt).getTime()) / (1000 * 60 * 60)
    : 999;

  const isOutdated = hoursSinceUpdate > OUTDATED_HOURS_THRESHOLD;
  const effectiveVerification =
    center?.verificationStatus === 'verified' && isOutdated
      ? 'outdated'
      : center?.verificationStatus || 'unverified';

  return {
    effectiveVerification,
    isOutdated,
    hoursSinceUpdate: Number(hoursSinceUpdate.toFixed(1)),
  };
}

export function enrichCenterWithFreshness(center, inventory = null) {
  return {
    ...center,
    inventory: inventory || null,
    ...getCenterFreshness(center, inventory),
  };
}

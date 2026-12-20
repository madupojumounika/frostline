export const CATEGORY_LABELS = {
  emergency_shelter: 'Emergency Shelter',
  blankets: 'Blankets',
  warm_clothing: 'Warm Clothing',
  food_water: 'Food & Water',
  heating_assistance: 'Heating Assistance',
  medical_assistance: 'Medical Assistance',
  other: 'Other Support',
};

export const STATUS_LABELS = {
  submitted: 'Submitted',
  matched: 'Matched',
  assigned: 'Assigned',
  accepted: 'Accepted',
  in_progress: 'In Progress',
  escalated: 'Escalated',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
};

export const URGENCY_META = {
  critical: {
    label: 'Critical',
    badgeClass: 'bg-urgent-100 text-urgent-700 border-urgent-500/30',
    dotClass: 'bg-urgent-600',
  },
  high: {
    label: 'High',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
  },
  medium: {
    label: 'Medium',
    badgeClass: 'bg-arctic-50 text-arctic-700 border-arctic-200',
    dotClass: 'bg-arctic-500',
  },
  low: {
    label: 'Low',
    badgeClass: 'bg-glacier-100 text-glacier-700 border-glacier-300',
    dotClass: 'bg-glacier-500',
  },
};

export const ROLE_DASHBOARD_PATH = {
  citizen: '/dashboard/citizen',
  volunteer: '/dashboard/volunteer',
  provider: '/dashboard/provider',
  admin: '/dashboard/admin',
};

export function formatRelativeTime(dateInput) {
  if (!dateInput) return 'Never';
  const diffMs = Date.now() - new Date(dateInput).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatCenterType(type) {
  const map = {
    warming_center: 'Warming Center',
    overnight_shelter: 'Overnight Shelter',
    supply_hub: 'Supply Hub',
    medical_post: 'Medical Post',
    community_hall: 'Community Hall',
  };
  return map[type] || 'Resource Center';
}

export const OUTDATED_HOURS_THRESHOLD = 12;

export function getEffectiveVerification(center) {
  if (!center) return 'unverified';
  if (center.effectiveVerification) return center.effectiveVerification;
  const updatedAt = center.inventory?.lastUpdatedAt || center.lastUpdatedAt;
  if (center.verificationStatus === 'verified' && updatedAt) {
    const hours = (Date.now() - new Date(updatedAt).getTime()) / (1000 * 60 * 60);
    if (hours > OUTDATED_HOURS_THRESHOLD) return 'outdated';
  }
  return center.verificationStatus || 'unverified';
}

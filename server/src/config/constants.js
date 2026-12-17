export const ROLES = {
  CITIZEN: 'citizen',
  VOLUNTEER: 'volunteer',
  PROVIDER: 'provider',
  ADMIN: 'admin',
};

export const REQUEST_CATEGORIES = [
  'emergency_shelter',
  'blankets',
  'warm_clothing',
  'food_water',
  'heating_assistance',
  'medical_assistance',
  'other',
];

export const URGENCY_LEVELS = ['low', 'medium', 'high', 'critical'];

export const REQUEST_STATUSES = [
  'submitted',
  'matched',
  'assigned',
  'accepted',
  'in_progress',
  'escalated',
  'resolved',
  'cancelled',
];

export const OPERATING_STATUSES = ['open', 'limited', 'full', 'closed'];

export const VERIFICATION_STATUSES = ['verified', 'unverified', 'outdated'];

export const VOLUNTEER_STATUSES = ['available', 'assigned', 'busy', 'offline'];

export const ASSIGNMENT_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'in_progress',
  'completed',
  'reassigned',
  'cancelled',
];

export const OUTDATED_HOURS_THRESHOLD = 12;

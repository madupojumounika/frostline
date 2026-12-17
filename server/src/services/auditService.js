import { ActivityLog } from '../models/ActivityLog.js';

export async function recordActivity({
  actor = null,
  actorRole = 'system',
  actorName = 'Frostline Engine',
  action,
  entityType,
  entityId = null,
  summary,
  metadata = {},
}) {
  return ActivityLog.create({
    actorId: actor?._id || actor?.id || null,
    actorRole: actor?.role || actorRole,
    actorName: actor?.name || actorName,
    action,
    entityType,
    entityId,
    summary,
    metadata,
  });
}

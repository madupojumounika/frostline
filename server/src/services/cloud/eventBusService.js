import { env } from '../../config/env.js';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import crypto from 'crypto';
import { OutboxEvent } from '../../models/OutboxEvent.js';

export const APPLICATION_EVENTS = {
  reported: 'EmergencyReported',
  classified: 'EmergencyClassified',
  assigned: 'EmergencyAssigned',
  statusUpdated: 'EmergencyStatusUpdated',
  resolved: 'EmergencyResolved',
};

class LocalEventBusProvider {
  constructor() {
    this.handlers = new Map();
  }

  on(eventName, handler) {
    const existing = this.handlers.get(eventName) || [];
    existing.push(handler);
    this.handlers.set(eventName, existing);
  }

  async publish(eventName, payload = {}) {
    const eventEnvelope = {
      eventName,
      timestamp: new Date().toISOString(),
      source: 'frostline.api',
      payload,
    };

    const listeners = this.handlers.get(eventName) || [];
    for (const handler of listeners) {
      try {
        await handler(eventEnvelope);
      } catch (err) {
        console.error(`[EventBus] Listener failed for ${eventName}:`, err.message);
      }
    }

    return eventEnvelope;
  }

  async publishApplicationEvent(eventName, payload = {}) {
    return this.publish(eventName, payload);
  }
}

export function createStableEventId(eventName, payload = {}) {
  const transitionKey =
    payload.transitionSeq !== undefined
      ? `:seq=${payload.transitionSeq}`
      : payload.timestamp
      ? `:${payload.timestamp}`
      : '';
  const seed =
    payload.eventId ||
    `${eventName}:${payload.requestId || 'unknown'}:${payload.status || 'unknown'}${transitionKey}`;
  return crypto.createHash('sha256').update(seed).digest('hex');
}

class AwsEventBridgeProvider extends LocalEventBusProvider {
  constructor() {
    super();
    this.client = new EventBridgeClient({ region: env.awsRegion || undefined });
  }

  async publish(eventName, payload = {}) {
    const stableEventId = createStableEventId(eventName, payload);
    const envelope = {
      eventId: stableEventId,
      eventName,
      timestamp: payload.timestamp || new Date().toISOString(),
      source: 'frostline.api',
      payload: {
        requestId: payload.requestId,
        status: payload.status,
      },
    };

    try {
      await OutboxEvent.findOneAndUpdate(
        { eventId: stableEventId },
        {
          $setOnInsert: {
            eventId: stableEventId,
            eventName,
            payload: envelope.payload,
          },
        },
        { upsert: true, new: true }
      );

      await this.publishOutbox(stableEventId);
    } catch (error) {
      console.error('[Frostline] EventBridge publish failed', {
        errorCategory: error?.name || 'unknown',
        eventName,
      });
    }

    return envelope;
  }

  async publishApplicationEvent(eventName, payload = {}) {
    return this.publish(eventName, payload);
  }

  async publishOutbox(eventId = null) {
    const filter = eventId
      ? { eventId, status: { $ne: 'delivered' } }
      : { status: { $ne: 'delivered' } };
    const events = await OutboxEvent.find(filter).sort({ createdAt: 1 }).limit(25);

    for (const event of events) {
      const detail = {
        eventId: event.eventId,
        requestId: event.payload.requestId,
        timestamp: event.createdAt?.toISOString?.() || new Date().toISOString(),
        status: event.payload.status,
      };
      try {
        const response = await this.client.send(new PutEventsCommand({
          Entries: [{
            Source: 'frostline.api',
            DetailType: event.eventName,
            EventBusName: env.eventBusName,
            Detail: JSON.stringify(detail),
          }],
        }));
        const failure = response.FailedEntryCount > 0
          ? response.EntryResponses?.find((entry) => entry.ErrorCode)
          : null;

        if (failure) {
          event.status = 'failed';
          event.lastError = `${failure.ErrorCode || 'UnknownError'}:${failure.ErrorMessage || ''}`;
          event.attemptCount += 1;
          await event.save();
        } else {
          event.status = 'delivered';
          event.deliveredAt = new Date();
          event.attemptCount += 1;
          event.lastError = '';
          await event.save();
        }
      } catch (error) {
        event.status = 'failed';
        event.lastError = error?.name || 'PutEventsFailed';
        event.attemptCount += 1;
        await event.save().catch(() => {});
        console.error('[Frostline] EventBridge PutEvents failed', {
          errorCategory: error?.name || 'unknown',
          eventName: event.eventName,
        });
      }
    }
  }
}

export const eventBusService =
  env.eventBusProvider === 'eventbridge'
    ? new AwsEventBridgeProvider()
    : new LocalEventBusProvider();

export async function flushPendingEventOutbox() {
  if (env.eventBusProvider !== 'eventbridge') return;
  await eventBusService.publishOutbox();
}

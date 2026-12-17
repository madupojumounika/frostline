import { env } from '../../config/env.js';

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
}

class FutureAwsEventBridgeProvider extends LocalEventBusProvider {
  async publish(eventName, payload = {}) {
    const envelope = await super.publish(eventName, payload);
    return envelope;
  }
}

export const eventBusService =
  env.eventBusProvider === 'eventbridge'
    ? new FutureAwsEventBridgeProvider()
    : new LocalEventBusProvider();

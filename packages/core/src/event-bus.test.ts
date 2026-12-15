import { describe, expect, it, vi } from 'vitest';
import { TypedEventBus } from './event-bus.js';

describe('TypedEventBus', () => {
  it('delivers typed payloads to multiple listeners', async () => {
    const bus = new TypedEventBus();
    const received: string[] = [];

    bus.subscribe('aegus.initialized', (payload) => {
      received.push(`first:${payload.timestamp}`);
    });
    bus.subscribe('aegus.initialized', (payload) => {
      received.push(`second:${payload.timestamp}`);
    });

    await bus.publish('aegus.initialized', { timestamp: '2026-12-15T12:00:00.000Z' });

    expect(received).toEqual([
      'first:2026-12-15T12:00:00.000Z',
      'second:2026-12-15T12:00:00.000Z',
    ]);
  });

  it('unsubscribes listeners cleanly', async () => {
    const bus = new TypedEventBus();
    const listener = vi.fn();

    const unsubscribe = bus.subscribe('project.opened', listener);
    expect(bus.listenerCount('project.opened')).toBe(1);

    unsubscribe();
    expect(bus.listenerCount('project.opened')).toBe(0);

    await bus.publish('project.opened', {
      projectId: 'proj-1',
      rootUri: 'file:///workspace',
      timestamp: '2026-12-15T12:00:00.000Z',
    });

    expect(listener).not.toHaveBeenCalled();
  });

  it('isolates failing listeners so subsequent listeners still execute', async () => {
    const errors: unknown[] = [];
    const bus = new TypedEventBus({
      onListenerError: (_event, error) => {
        errors.push(error);
      },
    });

    const healthyListener = vi.fn();

    bus.subscribe('aegus.initialized', () => {
      throw new Error('listener boom');
    });
    bus.subscribe('aegus.initialized', healthyListener);

    await expect(
      bus.publish('aegus.initialized', { timestamp: '2026-12-15T12:00:00.000Z' })
    ).resolves.toBeUndefined();

    expect(healthyListener).toHaveBeenCalledTimes(1);
    expect(errors).toHaveLength(1);
  });
});

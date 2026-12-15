import { describe, expect, it, vi } from 'vitest';
import { createLogger, type LogSink, type StructuredLogEntry } from '@aegus/telemetry';
import { AegusApplication, AegusLifecycleError } from './application.js';

function createSilentLogger(): { logger: ReturnType<typeof createLogger>; entries: StructuredLogEntry[] } {
  const entries: StructuredLogEntry[] = [];
  const sink: LogSink = {
    write(entry: StructuredLogEntry): void {
      entries.push(entry);
    },
  };
  return {
    entries,
    logger: createLogger({ component: 'test-app', level: 'debug', sink }),
  };
}

describe('AegusApplication', () => {
  it('initializes, updates status, and emits aegus.initialized', async () => {
    const { logger } = createSilentLogger();
    const app = new AegusApplication({ logger });
    const initializedListener = vi.fn();
    app.events.subscribe('aegus.initialized', initializedListener);

    expect(app.getStatus().state).toBe('created');

    await app.initialize();

    const status = app.getStatus();
    expect(status.state).toBe('ready');
    expect(status.initializedAt).not.toBeNull();
    expect(status.error).toBeNull();
    expect(initializedListener).toHaveBeenCalledTimes(1);
  });

  it('handles repeated and concurrent initialization safely', async () => {
    const { logger } = createSilentLogger();
    const onInitialize = vi.fn(async () => {
      await Promise.resolve();
    });
    const app = new AegusApplication({ logger, onInitialize });

    await Promise.all([app.initialize(), app.initialize()]);
    await app.initialize();

    expect(onInitialize).toHaveBeenCalledTimes(1);
    expect(app.getStatus().state).toBe('ready');
  });

  it('transitions to failed state when initialization throws', async () => {
    const { logger } = createSilentLogger();
    const app = new AegusApplication({
      logger,
      onInitialize: () => {
        throw new Error('startup failure');
      },
    });

    await expect(app.initialize()).rejects.toThrow(AegusLifecycleError);

    const status = app.getStatus();
    expect(status.state).toBe('failed');
    expect(status.error?.code).toBe('INITIALIZATION_FAILED');
    expect(status.error?.message).toContain('startup failure');
  });

  it('disposes registered resources, emits aegus.disposed, and is safe to repeat', async () => {
    const { logger } = createSilentLogger();
    const app = new AegusApplication({ logger });
    const disposeOrder: string[] = [];
    const disposedListener = vi.fn();

    app.events.subscribe('aegus.disposed', disposedListener);
    app.registerDisposable({
      dispose: () => {
        disposeOrder.push('first');
      },
    });
    app.registerDisposable({
      dispose: () => {
        disposeOrder.push('second');
      },
    });

    await app.initialize();
    await app.dispose();
    await app.dispose();

    const status = app.getStatus();
    expect(status.state).toBe('disposed');
    expect(status.disposedAt).not.toBeNull();
    expect(disposeOrder).toEqual(['second', 'first']);
    expect(disposedListener).toHaveBeenCalledTimes(1);
    expect(app.events.listenerCount('aegus.disposed')).toBe(0);
  });
});

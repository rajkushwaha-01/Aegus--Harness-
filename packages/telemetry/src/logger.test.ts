import { describe, expect, it } from 'vitest';
import { createLogger, type LogSink, type StructuredLogEntry } from './index.js';

function createMemorySink(): { entries: StructuredLogEntry[]; sink: LogSink } {
  const entries: StructuredLogEntry[] = [];
  return {
    entries,
    sink: {
      write(entry: StructuredLogEntry): void {
        entries.push(entry);
      },
    },
  };
}

describe('@aegus/telemetry', () => {
  it('filters log entries below configured log level', () => {
    const { entries, sink } = createMemorySink();
    const logger = createLogger({ component: 'core', level: 'warn', sink });

    logger.debug('debug message');
    logger.info('info message');
    logger.warn('warn message');
    logger.error('error message');

    expect(entries).toHaveLength(2);
    expect(entries[0]?.level).toBe('warn');
    expect(entries[1]?.level).toBe('error');
  });

  it('produces structured entries with timestamp, component, message, and metadata', () => {
    const { entries, sink } = createMemorySink();
    const logger = createLogger({ component: 'aegus-app', level: 'debug', sink });

    logger.info('Application initialized', { state: 'ready', durationMs: 12 });

    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry).toBeDefined();
    expect(entry?.component).toBe('aegus-app');
    expect(entry?.level).toBe('info');
    expect(entry?.message).toBe('Application initialized');
    expect(entry?.metadata).toEqual({ state: 'ready', durationMs: 12 });
    expect(Number.isNaN(Date.parse(entry?.timestamp ?? ''))).toBe(false);
  });

  it('redacts sensitive metadata keys and common credential patterns', () => {
    const { entries, sink } = createMemorySink();
    const logger = createLogger({ component: 'security-test', level: 'debug', sink });

    logger.error('Auth failed with Bearer supersecrettoken12345 and sk-1234567890abcdef1234', {
      apiKey: 'secret-api-key',
      nested: {
        token: 'ghp_1234567890abcdefghij123456',
        safeField: 'visible',
      },
    });

    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry?.message).not.toContain('supersecrettoken12345');
    expect(entry?.message).not.toContain('sk-1234567890abcdef1234');
    expect(entry?.message).toContain('[REDACTED]');
    expect(entry?.metadata).toEqual({
      apiKey: '[REDACTED]',
      nested: {
        token: '[REDACTED]',
        safeField: 'visible',
      },
    });
  });

  it('supports updating log level dynamically and creating child loggers', () => {
    const { entries, sink } = createMemorySink();
    const logger = createLogger({ component: 'root', level: 'error', sink });

    logger.info('ignored');
    expect(entries).toHaveLength(0);

    logger.setLevel('info');
    const child = logger.child('event-bus');
    child.info('subscribed');

    expect(entries).toHaveLength(1);
    expect(entries[0]?.component).toBe('event-bus');
  });
});

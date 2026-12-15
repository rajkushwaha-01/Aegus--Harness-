import { redactMetadata, redactString } from './redaction.js';

/**
 * Supported log severity levels in ascending order.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/**
 * Structured log entry emitted by {@link Logger}.
 */
export interface StructuredLogEntry {
  readonly timestamp: string;
  readonly level: LogLevel;
  readonly component: string;
  readonly message: string;
  readonly metadata?: Record<string, unknown>;
}

/**
 * Local destination for {@link StructuredLogEntry} records.
 */
export interface LogSink {
  write(entry: StructuredLogEntry): void;
}

/**
 * Configuration options for creating a {@link Logger}.
 */
export interface LoggerOptions {
  readonly component: string;
  readonly level?: LogLevel;
  readonly sink?: LogSink;
}

/**
 * Default local console sink formatting structured log entries as JSON lines.
 */
export const consoleLogSink: LogSink = {
  write(entry: StructuredLogEntry): void {
    const serialized = JSON.stringify(entry);
    switch (entry.level) {
      case 'debug':
      case 'info':
        console.info(serialized);
        break;
      case 'warn':
        console.warn(serialized);
        break;
      case 'error':
        console.error(serialized);
        break;
    }
  },
};

/**
 * Local structured logger with configurable level and automatic secret redaction.
 */
export class Logger {
  private readonly component: string;
  private level: LogLevel;
  private readonly sink: LogSink;

  public constructor(options: LoggerOptions) {
    this.component = options.component;
    this.level = options.level ?? 'info';
    this.sink = options.sink ?? consoleLogSink;
  }

  public getLevel(): LogLevel {
    return this.level;
  }

  public setLevel(level: LogLevel): void {
    this.level = level;
  }

  public child(component: string): Logger {
    return new Logger({
      component,
      level: this.level,
      sink: this.sink,
    });
  }

  public debug(message: string, metadata?: Record<string, unknown>): void {
    this.log('debug', message, metadata);
  }

  public info(message: string, metadata?: Record<string, unknown>): void {
    this.log('info', message, metadata);
  }

  public warn(message: string, metadata?: Record<string, unknown>): void {
    this.log('warn', message, metadata);
  }

  public error(message: string, metadata?: Record<string, unknown>): void {
    this.log('error', message, metadata);
  }

  public log(level: LogLevel, message: string, metadata?: Record<string, unknown>): void {
    if (LOG_LEVEL_PRIORITY[level] < LOG_LEVEL_PRIORITY[this.level]) {
      return;
    }

    const sanitizedMetadata = redactMetadata(metadata);
    const entry: StructuredLogEntry =
      sanitizedMetadata !== undefined
        ? {
            timestamp: new Date().toISOString(),
            level,
            component: this.component,
            message: redactString(message),
            metadata: sanitizedMetadata,
          }
        : {
            timestamp: new Date().toISOString(),
            level,
            component: this.component,
            message: redactString(message),
          };

    this.sink.write(entry);
  }
}

/**
 * Creates a {@link Logger} instance for a specific component.
 */
export function createLogger(options: LoggerOptions): Logger {
  return new Logger(options);
}

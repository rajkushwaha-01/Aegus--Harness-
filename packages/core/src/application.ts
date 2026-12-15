import type { ApplicationError } from '@aegus/contracts';
import { createLogger, type Logger } from '@aegus/telemetry';
import { TypedEventBus } from './event-bus.js';

/**
 * Valid lifecycle states for {@link AegusApplication}.
 */
export type ApplicationLifecycleState =
  | 'created'
  | 'initializing'
  | 'ready'
  | 'failed'
  | 'disposing'
  | 'disposed';

/**
 * Inspectable status snapshot of {@link AegusApplication}.
 */
export interface ApplicationStatus {
  readonly state: ApplicationLifecycleState;
  readonly initializedAt: string | null;
  readonly disposedAt: string | null;
  readonly error: ApplicationError | null;
}

/**
 * Resource that can be deterministically cleaned up during application disposal.
 */
export interface Disposable {
  dispose(): void | Promise<void>;
}

/**
 * Context provided to initialization hooks during {@link AegusApplication.initialize}.
 */
export interface ApplicationInitContext {
  readonly eventBus: TypedEventBus;
  readonly logger: Logger;
  registerDisposable(disposable: Disposable): void;
}

/**
 * Configuration options for {@link AegusApplication}.
 */
export interface AegusApplicationOptions {
  readonly logger?: Logger;
  readonly onInitialize?: (context: ApplicationInitContext) => void | Promise<void>;
}

/**
 * Error thrown when an invalid lifecycle operation occurs on {@link AegusApplication}.
 */
export class AegusLifecycleError extends Error {
  public readonly applicationError: ApplicationError;

  public constructor(applicationError: ApplicationError) {
    super(applicationError.message);
    this.name = 'AegusLifecycleError';
    this.applicationError = applicationError;
  }
}

function toApplicationError(error: unknown, code: string): ApplicationError {
  if (error instanceof AegusLifecycleError) {
    return error.applicationError;
  }
  if (error instanceof Error) {
    return {
      code,
      message: error.message,
      details: { name: error.name },
      recoverable: false,
    };
  }
  return {
    code,
    message: String(error),
    recoverable: false,
  };
}

/**
 * Central application coordinator managing lifecycle, event bus, and disposable resources.
 */
export class AegusApplication {
  public readonly events: TypedEventBus;
  public readonly logger: Logger;

  private readonly onInitialize:
    | ((context: ApplicationInitContext) => void | Promise<void>)
    | undefined;
  private readonly disposables: Disposable[] = [];

  private state: ApplicationLifecycleState = 'created';
  private initializedAt: string | null = null;
  private disposedAt: string | null = null;
  private error: ApplicationError | null = null;
  private initPromise: Promise<void> | null = null;
  private disposePromise: Promise<void> | null = null;

  public constructor(options: AegusApplicationOptions = {}) {
    this.logger = options.logger ?? createLogger({ component: 'aegus-core' });
    this.events = new TypedEventBus({
      logger: this.logger.child('event-bus'),
    });
    this.onInitialize = options.onInitialize;
  }

  /**
   * Registers a resource to be disposed when the application shuts down.
   */
  public registerDisposable(disposable: Disposable): void {
    if (this.state === 'disposing' || this.state === 'disposed') {
      throw new AegusLifecycleError({
        code: 'APPLICATION_DISPOSED',
        message: 'Cannot register disposable after application disposal has started',
        recoverable: false,
      });
    }
    this.disposables.push(disposable);
  }

  /**
   * Initializes the application and emits `aegus.initialized`.
   * Safe to call repeatedly once ready or while initialization is in flight.
   */
  public async initialize(): Promise<void> {
    if (this.state === 'ready') {
      this.logger.debug('Initialization skipped; application is already ready');
      return;
    }

    if (this.state === 'initializing' && this.initPromise !== null) {
      return this.initPromise;
    }

    if (this.state === 'disposing' || this.state === 'disposed') {
      throw new AegusLifecycleError({
        code: 'INVALID_LIFECYCLE_STATE',
        message: `Cannot initialize application in state "${this.state}"`,
        recoverable: false,
      });
    }

    if (this.state === 'failed') {
      throw new AegusLifecycleError({
        code: 'INVALID_LIFECYCLE_STATE',
        message: 'Cannot initialize application after a failed initialization',
        details: this.error ? { previousError: this.error } : undefined,
        recoverable: false,
      });
    }

    this.initPromise = this.performInitialize();
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  /**
   * Returns a snapshot of the current application lifecycle status.
   */
  public getStatus(): ApplicationStatus {
    return {
      state: this.state,
      initializedAt: this.initializedAt,
      disposedAt: this.disposedAt,
      error: this.error,
    };
  }

  /**
   * Disposes all registered resources, emits `aegus.disposed`, and clears event listeners.
   * Safe to call multiple times.
   */
  public async dispose(): Promise<void> {
    if (this.state === 'disposed') {
      return;
    }

    if (this.state === 'disposing' && this.disposePromise !== null) {
      return this.disposePromise;
    }

    this.disposePromise = this.performDispose();
    try {
      await this.disposePromise;
    } finally {
      this.disposePromise = null;
    }
  }

  private async performInitialize(): Promise<void> {
    this.state = 'initializing';
    this.error = null;
    this.logger.info('Initializing Aegus application');

    try {
      if (this.onInitialize) {
        await this.onInitialize({
          eventBus: this.events,
          logger: this.logger,
          registerDisposable: (disposable) => {
            this.registerDisposable(disposable);
          },
        });
      }

      const timestamp = new Date().toISOString();
      this.initializedAt = timestamp;
      this.state = 'ready';
      this.logger.info('Aegus application ready', { initializedAt: timestamp });
      await this.events.publish('aegus.initialized', { timestamp });
    } catch (err: unknown) {
      const appError = toApplicationError(err, 'INITIALIZATION_FAILED');
      this.error = appError;
      this.state = 'failed';
      this.logger.error('Aegus application initialization failed', {
        code: appError.code,
        message: appError.message,
      });
      throw new AegusLifecycleError(appError);
    }
  }

  private async performDispose(): Promise<void> {
    this.state = 'disposing';
    this.logger.info('Disposing Aegus application');

    const timestamp = new Date().toISOString();
    await this.events.publish('aegus.disposed', { timestamp });

    const toDispose = [...this.disposables].reverse();
    this.disposables.length = 0;

    for (const resource of toDispose) {
      try {
        await resource.dispose();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error('Error while disposing resource', { error: message });
      }
    }

    this.events.clear();
    this.disposedAt = new Date().toISOString();
    this.state = 'disposed';
    this.logger.info('Aegus application disposed', { disposedAt: this.disposedAt });
  }
}

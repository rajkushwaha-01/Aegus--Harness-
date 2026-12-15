import type { AegusEventMap, AegusEventName } from '@aegus/contracts';
import type { Logger } from '@aegus/telemetry';

/**
 * Listener function for a specific Aegus event.
 */
export type EventListener<K extends AegusEventName> = (
  payload: AegusEventMap[K]
) => void | Promise<void>;

/**
 * Function returned by {@link TypedEventBus.subscribe} to remove the listener.
 */
export type Unsubscribe = () => void;

export interface TypedEventBusOptions {
  readonly logger?: Logger;
  readonly onListenerError?: (event: AegusEventName, error: unknown) => void;
}

/**
 * Lightweight, strongly-typed publish/subscribe event bus with listener isolation.
 */
export class TypedEventBus {
  private readonly listeners = new Map<AegusEventName, Set<EventListener<AegusEventName>>>();
  private readonly logger: Logger | undefined;
  private readonly onListenerError: ((event: AegusEventName, error: unknown) => void) | undefined;

  public constructor(options: TypedEventBusOptions = {}) {
    this.logger = options.logger;
    this.onListenerError = options.onListenerError;
  }

  /**
   * Subscribes a listener to a typed event and returns an unsubscribe callback.
   */
  public subscribe<K extends AegusEventName>(
    event: K,
    listener: EventListener<K>
  ): Unsubscribe {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const erased = listener as EventListener<AegusEventName>;
    set.add(erased);

    return () => {
      this.unsubscribe(event, listener);
    };
  }

  /**
   * Removes a previously registered listener from an event.
   */
  public unsubscribe<K extends AegusEventName>(event: K, listener: EventListener<K>): void {
    const set = this.listeners.get(event);
    if (!set) {
      return;
    }
    set.delete(listener as EventListener<AegusEventName>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  /**
   * Publishes an event to all current listeners.
   * Failing listeners are isolated and reported without interrupting other listeners.
   */
  public async publish<K extends AegusEventName>(
    event: K,
    payload: AegusEventMap[K]
  ): Promise<void> {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) {
      return;
    }

    const snapshot = [...set];
    for (const listener of snapshot) {
      try {
        await listener(payload);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger?.error('Event listener threw an error', {
          event,
          error: message,
        });
        this.onListenerError?.(event, error);
      }
    }
  }

  /**
   * Returns the current number of listeners registered for a given event.
   */
  public listenerCount(event: AegusEventName): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  /**
   * Removes all registered listeners across all events.
   */
  public clear(): void {
    this.listeners.clear();
  }
}

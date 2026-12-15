# Event System

Aegus uses a lightweight, strongly-typed publish/subscribe event bus (`TypedEventBus` in `@aegus/core`) backed by event contracts in `@aegus/contracts`.

---

## Event Contracts

All event names and payload schemas are defined in `packages/contracts/src/events.ts` (`AegusEventMap`):

| Event Name | Phase 1 Producer | Purpose |
| :--- | :--- | :--- |
| `aegus.initialized` | `AegusApplication` | Emitted when application reaches `ready` state. |
| `aegus.disposed` | `AegusApplication` | Emitted at the start of `dispose()` before listeners are cleared. |
| `project.opened` | *(Planned)* | Emitted when a workspace project is opened. |
| `scan.started` | *(Planned)* | Emitted when deterministic project scanning begins. |
| `scan.completed` | *(Planned)* | Emitted when scanning finishes with node/edge counts. |
| `scan.failed` | *(Planned)* | Emitted when scanning fails with an `ApplicationError`. |
| `file.changed` | *(Planned)* | Emitted when a tracked workspace file changes. |

---

## Subscribing and Publishing

```ts
const unsubscribe = app.events.subscribe('aegus.initialized', (payload) => {
  // payload is strongly typed as { timestamp: string }
  console.log('Initialized at', payload.timestamp);
});

// Later, remove the listener:
unsubscribe();
```

### Listener Isolation

`TypedEventBus.publish()` snapshots the current listener set and invokes each listener inside a `try / catch` block. If one listener throws synchronously or rejects asynchronously:

1. The error is logged via `@aegus/telemetry` (and forwarded to `onListenerError` if configured).
2. Remaining listeners for that event still execute normally.
3. During `AegusApplication.dispose()`, all listeners are cleared after `aegus.disposed` is published.

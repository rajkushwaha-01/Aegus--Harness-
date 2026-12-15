# Core Application Lifecycle

`AegusApplication` in `@aegus/core` coordinates application initialization, status inspection, event bus lifecycle, and deterministic resource disposal.

---

## Lifecycle States

```text
created ──► initializing ──► ready ──► disposing ──► disposed
                 │                         ▲
                 ▼                         │
               failed ─────────────────────┘
```

| State | Meaning |
| :--- | :--- |
| `created` | Instance constructed; no initialization has started. |
| `initializing` | `initialize()` is actively executing startup hooks. |
| `ready` | Initialization succeeded; `aegus.initialized` emitted. |
| `failed` | Initialization threw an error; `status.error` holds a structured `ApplicationError`. |
| `disposing` | `dispose()` is emitting `aegus.disposed` and cleaning up registered resources. |
| `disposed` | All resources disposed and event bus cleared. |

---

## Lifecycle Guarantees

- **Idempotent initialization when ready:** Calling `initialize()` when already `ready` is a safe no-op. Concurrent calls while `initializing` share the same in-flight promise.
- **Safe failure handling:** If initialization fails, `state` transitions to `failed`, `status.error` records an `ApplicationError`, and `AegusLifecycleError` is thrown. Re-initializing from `failed` or `disposed` is rejected explicitly.
- **Idempotent disposal:** Calling `dispose()` multiple times or concurrently is safe. Registered `Disposable` resources are disposed in reverse registration order (LIFO), and errors in one disposable are logged without preventing remaining disposables from running.
- **Inspectable status:** `app.getStatus()` returns `{ state, initializedAt, disposedAt, error }`.

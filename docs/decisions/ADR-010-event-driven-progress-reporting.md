# ADR-010: Event-Driven Progress Reporting

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Operations like workspace scanning, AST analysis, task execution, and verification can take noticeable time on large repositories. Both the VS Code UI (`apps/vscode`) and local telemetry/audit logs (`packages/telemetry`) need real-time visibility into progress, warnings, and stage transitions without coupling core services to UI callbacks.

## Decision

Core services will emit **typed, structured progress and lifecycle events** (defined in `packages/contracts`) through an event-driven reporting mechanism rather than writing directly to console logs or VS Code progress APIs.

## Alternatives Considered

- **Direct `console.log` or callback-per-method:** Unstructured, hard to filter, and couples core logic to specific UIs.
- **Polling state:** Adds unnecessary latency and complexity for streaming progress updates.

## Consequences

- **Positive:** Decouples UI rendering and audit logging from core execution; enables deterministic testing of emitted events; supports rich progress indicators in VS Code.
- **Negative:** Requires defining and maintaining typed event contracts for major pipeline stages.

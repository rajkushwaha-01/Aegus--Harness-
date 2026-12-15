# ADR-009: Typed Internal Contracts

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Aegus comprises 16+ modular packages that exchange complex data structures (project snapshots, graphs, task nodes, permission decisions, execution requests, verification reports) and persist data to disk. TypeScript types alone are erased at runtime and cannot validate JSON loaded from disk or payloads returned by external providers.

## Decision

All shared domain types, error structures, event payloads, and persistence schemas will be defined in `packages/contracts` using **Zod** for runtime validation alongside inferred TypeScript types.

## Alternatives Considered

- **TypeScript interfaces only:** No runtime safety when reading persisted snapshots or parsing external inputs.
- **JSON Schema + separate TypeScript types:** Risk of schema-to-type drift over time.

## Consequences

- **Positive:** Single source of truth for compile-time types and runtime validation; clear failure diagnostics when persisted or external data is malformed; clean decoupling between packages.
- **Negative:** Adds `zod` as a core runtime dependency in `packages/contracts` and requires discipline to keep schemas backward-compatible or explicitly versioned.

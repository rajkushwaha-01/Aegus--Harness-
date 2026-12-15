# ADR-001: TypeScript Monorepo

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Aegus consists of multiple distinct subsystems—project scanning, graph modeling, language analysis, task planning, permission gating, controlled execution, provider adapters, verification, and a VS Code extension host. We need a repository and language structure that enforces strict module boundaries, shares typed contracts cleanly, and integrates natively with the VS Code extension ecosystem.

## Decision

We will structure Aegus as a **TypeScript monorepo** using **pnpm workspaces** (`apps/*` and `packages/*`) with strict TypeScript configuration (`tsconfig.base.json`) shared across all packages.

## Alternatives Considered

- **Single monolithic package:** Simpler initial setup, but makes it too easy to leak VS Code APIs into core logic or blur boundaries between permissioning, execution, and provider adapters.
- **Polyrepo (separate repositories per package):** Enforces isolation, but slows down cross-package refactoring of shared contracts and complicates integration testing.
- **Plain JavaScript:** Removes compile-time type safety across complex graph, task, and permission contracts.

## Consequences

- **Positive:** Compile-time enforcement of package boundaries, shared strict TypeScript settings, unified fixture-based integration testing, and atomic cross-package changes.
- **Negative:** Requires workspace tooling (`pnpm`) and discipline to maintain clean package dependency graphs without cycles.

# ADR-007: Local-First Storage

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Developers frequently work on proprietary or sensitive codebases where uploading project graphs, engineering memory, or audit logs to a remote backend is unacceptable or unnecessary. Furthermore, Aegus must remain functional offline for scanning, graph queries, and local verification.

## Decision

All project snapshots, Project Graphs, task states, audit logs, and project memory will be stored **locally** on the developer's machine via `packages/storage` in versioned, inspectable formats. Aegus will not require a remote backend.

## Alternatives Considered

- **Cloud-hosted database / sync service:** Adds operational overhead, authentication complexity, and privacy/security barriers for local development.

## Consequences

- **Positive:** Complete user ownership of data, offline capability, zero backend infrastructure cost, and transparent, inspectable local artifacts.
- **Negative:** Cross-machine sync is not automatic (unless users explicitly version selected `.aegus/` artifacts), and local storage schemas must handle migrations cleanly.

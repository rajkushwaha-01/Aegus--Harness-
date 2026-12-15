# ADR-005: Project Graph as Core Intelligence

**Status:** Accepted  
**Date:** 2026-12-15

## Context

A flat list of files is insufficient for reasoning about software architecture. When planning changes, assembling context, or evaluating the blast radius of an edit, Aegus needs to understand how packages, files, modules, configs, and tests relate to one another.

## Decision

Aegus will model every scanned workspace as a typed, queryable **Project Graph** (`packages/project-graph`) containing structural nodes and directed dependency/relationship edges, serving as the central intelligence substrate for context assembly, task planning, and change impact analysis.

## Alternatives Considered

- **Flat file index + grep:** Insufficient for transitive dependency queries, entrypoint discovery, or impact analysis.
- **Ad-hoc in-memory maps per feature:** Leads to duplicated parsing and inconsistent views of project structure across context, task, and change engines.

## Consequences

- **Positive:** Single source of architectural truth; enables precise, token-budgeted context slicing, impact analysis in `change-intelligence`, and architecture-aware task decomposition.
- **Negative:** Requires careful schema versioning and incremental update strategies as repositories grow.

# ADR-008: Controlled Execution

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Giving an AI agent direct, unrestricted access to filesystem writes and shell execution creates severe safety risks—including accidental data loss, workspace boundary escapes, secret exposure, and unapproved destructive commands.

## Decision

Aegus will enforce **controlled execution** through a strict two-part boundary:
1. `packages/agent-runtime` cannot touch the filesystem or terminal directly; it must submit structured operation requests to `packages/execution-engine`.
2. `packages/execution-engine` must consult `packages/permission-engine` for policy evaluation and explicit user approval before executing any mutating or terminal operation.

## Alternatives Considered

- **Direct tool execution by agent runtime:** Simpler to wire, but mixes reasoning with raw side effects and makes consistent security enforcement and auditing difficult.

## Consequences

- **Positive:** Uniform enforcement of workspace boundaries, secret-file protections, command allowlists, timeouts, and approval prompts; complete audit trail of every attempted and executed operation.
- **Negative:** Slightly more boilerplate when adding new operation types, as each must be modeled in `contracts`, `permission-engine`, and `execution-engine`.

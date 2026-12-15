# ADR-003: VS Code Independent Core

**Status:** Accepted  
**Date:** 2026-12-15

## Context

While VS Code is the first platform (ADR-002), coupling core engineering logic (scanning, graph construction, task planning, permissioning, execution, verification) directly to the `vscode` module would make headless testing slow, prevent CLI or CI reuse, and lock Aegus's intelligence to a single editor's runtime.

## Decision

All core packages under `packages/*` must remain **strictly independent of the VS Code API**. Only `apps/vscode` is permitted to import `vscode`. Core packages must run in standard Node.js.

## Alternatives Considered

- **Direct `vscode` imports in core packages:** Convenient for `vscode.workspace.fs` or `vscode.window`, but makes unit/integration testing require the VS Code test electron host and blocks headless/CLI execution.

## Consequences

- **Positive:** Fast, deterministic unit and integration tests in plain Node.js; clean separation between UI/host concerns and domain logic; future portability to CLI, CI runners, or other editors.
- **Negative:** Requires thin adapter interfaces in `apps/vscode` to bridge VS Code APIs (e.g., workspace folders, `SecretStorage`, UI prompts) to `packages/core`.

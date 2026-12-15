# ADR-002: VS Code as the First Platform

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Aegus is an AI-assisted software engineering control plane that needs an interactive environment where developers already edit code, inspect diffs, manage workspaces, and review approvals. Supporting every IDE or building a standalone editor from scratch would dilute engineering focus before the core control plane is proven.

## Decision

**Visual Studio Code** will be the first supported platform and primary host environment for Aegus (`apps/vscode`).

## Alternatives Considered

- **CLI-only first:** Fast to prototype, but lacks rich visual surfaces for inspecting Project Graphs, Task Graphs, diffs, and interactive approval workflows.
- **Multi-IDE from day one (VS Code + JetBrains + Neovim):** Multiply host-integration maintenance before core intelligence and verification engines exist.
- **Standalone desktop app:** Forces developers out of their existing editor and duplicates editor primitives.

## Consequences

- **Positive:** Immediate access to a large developer ecosystem, native workspace/file/terminal/diff/SecretStorage APIs, and TypeScript-first extension development.
- **Negative:** UI and host integration must conform to VS Code Extension Host constraints (which is mitigated by ADR-003).

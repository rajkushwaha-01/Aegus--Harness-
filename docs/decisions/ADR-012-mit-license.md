# ADR-012: MIT License

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Aegus is an open-source developer tooling project intended for broad adoption by individual engineers, open-source maintainers, and commercial engineering teams. The license must be clear, permissive, well-understood, and compatible with the VS Code and TypeScript ecosystems.

## Decision

Aegus will be licensed under the **MIT License** (`LICENSE` at repository root). All dependencies introduced into the project must be compatible with the MIT License.

## Alternatives Considered

- **Apache 2.0:** Also permissive with explicit patent grant, slightly more verbose; MIT is the standard convention in the TypeScript/Node.js/VS Code extension ecosystem.
- **GPL / AGPL:** Copyleft restrictions could limit adoption in enterprise and commercial tooling workflows.

## Consequences

- **Positive:** Maximum ecosystem compatibility, minimal friction for contributors and adopters, and straightforward dependency license compliance.
- **Negative:** Does not include an explicit patent grant clause (unlike Apache 2.0) or require downstream modifications to be open-sourced.

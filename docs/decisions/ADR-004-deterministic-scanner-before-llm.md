# ADR-004: Deterministic Scanner Before LLM

**Status:** Accepted  
**Date:** 2026-12-15

## Context

Many AI coding tools rely on an LLM to explore a repository ad-hoc, guess the tech stack, and infer file relationships. This approach is non-deterministic, slow, expensive in tokens, prone to hallucination, and fails completely offline.

## Decision

Aegus's `project-scanner`, `language-analyzers`, and `project-graph` packages must perform **deterministic, offline project discovery, language/framework detection, AST parsing, and dependency extraction** before and independently of any LLM.

## Alternatives Considered

- **LLM-driven repository exploration:** Flexible for unstructured prose, but unreliable for exact import graphs, framework versions, and reproducible architecture models.
- **Embedding/vector-only indexing:** Useful for fuzzy text similarity, but cannot answer exact structural questions like "what modules import this symbol?" or "are there circular dependencies?".

## Consequences

- **Positive:** 100% reproducible scans, zero token cost for project understanding, works completely offline, and provides concrete file/line evidence for every detected technology.
- **Negative:** Requires writing explicit language/framework detectors and AST analyzers for each supported ecosystem, and reporting unsupported ecosystems honestly rather than guessing.

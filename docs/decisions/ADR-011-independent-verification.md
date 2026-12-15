# ADR-011: Independent Verification

**Status:** Accepted  
**Date:** 2026-12-15

## Context

AI coding assistants frequently claim a task is complete based on their own generation of code, even when types fail to compile, tests break, or unintended files are modified. Trusting the generating agent to grade its own work undermines engineering reliability.

## Decision

Aegus will separate execution from verification via `packages/verification-engine`. Verification must independently run deterministic checks (type-checking, linting, unit/integration tests, and structural assertions) and collect concrete **Verification Evidence** before a task is marked verified.

## Alternatives Considered

- **Agent self-verification:** The agent decides when it is done based on its own reasoning. Unreliable and unverifiable.

## Consequences

- **Positive:** Objective, reproducible pass/fail evidence attached to every completed task; catches regressions and incomplete edits before user acceptance.
- **Negative:** Verification adds execution time after changes and requires configuring or detecting the target project's build/test commands accurately.

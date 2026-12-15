# ADR-006: Multi-Provider Architecture

**Status:** Accepted  
**Date:** 2026-12-15

## Context

LLM capabilities, pricing, latency, and privacy requirements vary across models and providers (cloud APIs and local models). Coupling Aegus's task engine or agent runtime to a single vendor SDK creates vendor lock-in and prevents users from choosing providers that fit their security or budget needs.

## Decision

Aegus will implement a **provider-independent architecture** via `packages/provider-adapters`, defining normalized request/response/streaming interfaces. Provider adapters are strictly stateless communication layers and must never modify workspace files or execute commands.

## Alternatives Considered

- **Single-provider integration:** Faster initial delivery, but locks users to one vendor and embeds provider-specific assumptions throughout the runtime.

## Consequences

- **Positive:** Users can switch or combine providers; core engineering workflows remain insulated from vendor SDK churn; easier to mock providers deterministically in tests.
- **Negative:** Must design a clean common capability abstraction (e.g., structured outputs, tool proposals, streaming) without lowest-common-denominator compromises.

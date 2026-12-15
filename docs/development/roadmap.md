# Aegus Development Roadmap

Aegus is built incrementally using a local-first, test-driven approach. Each phase has clear boundaries and must be verified before moving to the next.

---

## Phase 0 — Project Initialization & Engineering Foundation (Current)
**Objective:** Establish a clean, well-documented, strictly configured monorepo foundation.
- Repository structure, Git initialization, `.gitignore`, `LICENSE` (MIT).
- Root configuration (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`).
- Product vision, system architecture, package boundaries, and Project Intelligence specification.
- 12 foundational Architectural Decision Records (ADRs).
- `CONTRIBUTING.md`, `SECURITY.md`, `README.md`, and Phase 1 brief.

---

## Phase 1 — Project Intelligence (Deterministic Core)
**Objective:** Implement deterministic project understanding without any LLM dependency.
- **`packages/contracts`:** Core schemas (`ProjectSnapshot`, `ProjectGraph`, `ScanEvent`, `FileNode`, `FrameworkEvidence`) using Zod.
- **`packages/project-scanner`:** Workspace discovery, `.gitignore`-aware filtering, secret file exclusion, deterministic language & framework detection.
- **`packages/language-analyzers`:** TypeScript/JavaScript AST analyzer for imports, exports, and symbols.
- **`packages/project-graph`:** Graph model, dependency resolution, and query APIs.
- **`packages/storage`:** Versioned local JSON snapshot persistence.
- **Fixtures & Tests:** Realistic fixtures (`react-vite`, `node-express`, `mern`) with unit and integration tests.

---

## Phase 2 — Engineering Task Graph & Context Engine
**Objective:** Structure engineering work and assemble architecture-aware context.
- **`packages/task-engine`:** Task DAG model, dependency resolution, state transitions, and acceptance criteria.
- **`packages/context-engine`:** Query `project-graph` to build minimal, relevant, token-budgeted context slices.
- **`packages/change-intelligence`:** Diff analysis and graph-based impact assessment.

---

## Phase 3 — Controlled Execution & Multi-Provider Integration
**Objective:** Enable safe, permission-gated operations and provider-independent AI reasoning.
- **`packages/permission-engine`:** Policy evaluation, workspace boundary enforcement, command rules, and approval modes.
- **`packages/execution-engine`:** Controlled file read/write/patch and bounded terminal execution gated by `permission-engine`.
- **`packages/provider-adapters`:** Provider-independent LLM adapter interface and initial provider implementations.
- **`packages/agent-runtime`:** Structured agent loop that proposes operations through `execution-engine`.

---

## Phase 4 — Independent Verification & Local Memory
**Objective:** Close the loop with independent verification evidence and transparent project memory.
- **`packages/verification-engine`:** Automated execution of type-check, lint, test, and structural assertions producing verifiable evidence reports.
- **`packages/memory-engine`:** Local-first storage of engineering decisions, verified outcomes, and project conventions.
- **`packages/telemetry`:** Structured local audit logs and diagnostics.

---

## Phase 5 — VS Code Control Plane & Public Release
**Objective:** Deliver a cohesive, responsive Visual Studio Code extension experience.
- **`packages/core`:** Full end-to-end orchestration wiring all services.
- **`apps/vscode`:** Extension host, Project Graph explorer, Task Graph view, Permission approval prompts, Verification evidence viewer, and `SecretStorage` key management.
- **Release Readiness:** End-to-end integration testing, packaging (`.vsix`), documentation polish, and initial public release.

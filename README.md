# Aegus

**Aegus** is an open-source, local-first AI-assisted software engineering control plane for Visual Studio Code.

> **Project Status:** **Phase 1 — Monorepo Foundation & Core Application (Implemented).**
> The executable monorepo foundation is in place: `@aegus/contracts` (Zod schemas & typed events), `@aegus/core` (`AegusApplication` lifecycle & `TypedEventBus`), `@aegus/telemetry` (local structured logging with secret redaction), and `apps/vscode` (VS Code extension host with 3 working commands). Domain engines (project scanning, project graph, task graph, controlled execution, and verification) are planned for subsequent phases.

---

## Product Vision

Most AI coding tools operate as conversational assistants that guess context from ad-hoc file snippets and apply changes without architectural awareness or independent verification.

Aegus takes a control-plane approach to AI-assisted software engineering. Its goal is to make AI-assisted development **structured, understandable, controlled, and verifiable** by grounding every engineering action in deterministic project understanding, explicit permissions, and verifiable evidence.

---

## Core Engineering Workflow

Aegus is designed around a five-stage engineering pipeline:

```text
Project Intelligence
        ↓
Engineering Task Graph
        ↓
Controlled Execution
        ↓
Change Intelligence
        ↓
Verification Evidence
```

1. **Project Intelligence** — Deterministically discover files, languages, frameworks, AST structures, and dependencies to build a queryable Project Graph without relying on LLM guesses.
2. **Engineering Task Graph** — Organize engineering work into structured, dependency-aware tasks grounded in the project's architecture.
3. **Controlled Execution** — Route all file and terminal operations through an explicit Permission Engine and Execution Engine.
4. **Change Intelligence** — Track and analyze diffs, impacted modules, and architectural drift.
5. **Verification Evidence** — Independently run checks, tests, and validations to produce concrete evidence before work is accepted.

---

## Architecture Overview

Aegus is organized as a modular TypeScript monorepo with strict separation between the VS Code extension host and the core engineering engine:

```text
VS Code Extension Host (apps/vscode)
        │
Aegus Application Layer (packages/core)
        │
Core Services (scanner, graph, context, task, runtime, permission, execution, verification, change, memory)
        │
Infrastructure Adapters (provider-adapters, storage, telemetry, language-analyzers)
        │
Local Workspace & Storage
```

Key architectural invariants:
- Only `apps/vscode` may import the VS Code API.
- Core packages are independent of VS Code and runnable in standard Node.js.
- Deterministic project scanning runs before and independently of any LLM.
- Provider adapters are multi-provider and cannot directly modify workspace files.

See [docs/architecture/system-overview.md](docs/architecture/system-overview.md) and [docs/architecture/package-boundaries.md](docs/architecture/package-boundaries.md) for details.

---

## Planned Capabilities

- **Deterministic Project Scanner & Graph** — Offline workspace discovery, language/framework detection, AST analysis, and dependency graph construction.
- **Provider-Independent AI Integration** — Unified adapter interface supporting multiple LLM providers.
- **Permission-Gated Execution** — Workspace-bounded file and command execution with explicit approval policies.
- **Independent Verification** — Automated verification pipelines producing inspectable evidence.
- **Local-First Project Memory** — Transparent, locally stored snapshots, decisions, and engineering history.

---

## Repository Structure

```text
aegus/
├── apps/
│   └── vscode/                 # VS Code extension host (thin UI & integration layer)
├── packages/
│   ├── contracts/              # Shared TypeScript types, Zod schemas, and event contracts
│   ├── core/                   # Application orchestration and service wiring
│   ├── project-scanner/        # Deterministic workspace discovery and classification
│   ├── project-graph/          # Project architecture and dependency graph model
│   ├── language-analyzers/     # Language-specific AST and import/export analyzers
│   ├── context-engine/         # Architecture-aware context assembly
│   ├── task-engine/            # Structured engineering task graph management
│   ├── agent-runtime/          # Controlled agent loop (requests ops via execution-engine)
│   ├── provider-adapters/      # Multi-provider LLM adapters (read-only/stateless)
│   ├── permission-engine/      # Policy evaluation and approval gates
│   ├── execution-engine/       # Workspace-bounded file and command execution
│   ├── verification-engine/    # Independent verification and evidence collection
│   ├── change-intelligence/    # Diff analysis and impact assessment
│   ├── memory-engine/          # Transparent local project memory
│   ├── storage/                # Local-first snapshot and state persistence
│   └── telemetry/              # Local structured logging and diagnostics
├── fixtures/                   # Realistic sample projects for testing (react-vite, node-express, mern)
├── docs/
│   ├── product/                # Product vision and positioning
│   ├── architecture/           # System overview, package boundaries, pipelines
│   ├── decisions/              # Architectural Decision Records (ADRs)
│   ├── api/                    # Interface and contract documentation
│   └── development/            # Roadmap and engineering guides
├── scripts/                    # Repository maintenance and build scripts
└── tests/                      # Cross-package integration tests
```

---

## Development Setup

### Prerequisites

- **Node.js**: Current LTS (v22+ recommended; verified on v24.19.0)
- **pnpm**: v9+ (managed via `corepack` or standalone installation)
- **Git**: Installed and configured

If `pnpm` is not yet enabled on your system:

```bash
corepack enable
```

Or install globally via npm:

```bash
npm install -g pnpm
```

### Current Phase

Phase 1 (Monorepo Foundation & Core Application) is implemented. You can install dependencies, build, typecheck, lint, and run tests from the repository root:

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

See [docs/development/getting-started.md](docs/development/getting-started.md) for instructions on launching the VS Code extension in the Extension Development Host.

---

## Roadmap

See [docs/development/roadmap.md](docs/development/roadmap.md) for the full phase-by-phase plan, from Phase 0 (Foundation) through Phase 1 (Project Intelligence) and toward the first public release.

---

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for coding standards, package boundaries, and commit conventions.
- Read [SECURITY.md](SECURITY.md) for security principles and vulnerability reporting.

---

## License

Aegus is licensed under the [MIT License](LICENSE).

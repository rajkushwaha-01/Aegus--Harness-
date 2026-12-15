# System Overview

Aegus is architected as a layered, modular TypeScript monorepo. The design enforces strict separation between the editor host (`apps/vscode`), the core control-plane logic (`packages/*`), and external infrastructure (LLM providers, filesystem, terminal, local storage).

---

## Layered Architecture

```text
┌─────────────────────────────────────────────────────────────┐
│                VS Code Extension Host                       │
│                      (apps/vscode)                          │
│   Commands, Webviews, TreeViews, SecretStorage, Workspace   │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 Aegus Application Layer                     │
│                     (packages/core)                         │
│   Lifecycle wiring, workflow coordination, event bus        │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      Core Services                          │
│  project-scanner │ project-graph │ context-engine           │
│  task-engine     │ agent-runtime │ permission-engine        │
│  execution-engine│ change-intel  │ verification-engine      │
│  memory-engine   │ contracts (shared schemas & events)      │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                  Infrastructure Adapters                    │
│  provider-adapters │ language-analyzers │ storage │telemetry│
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│               Local Workspace and Storage                   │
│       Workspace files, local snapshots, audit logs          │
└─────────────────────────────────────────────────────────────┘
```

---

## Layer Responsibilities & Boundaries

### 1. VS Code Extension Host (`apps/vscode`)
- **Responsibility:** Integrates Aegus with Visual Studio Code—activation lifecycle, commands, tree views, webview panels, status bar, workspace folder mapping, and `SecretStorage` for provider credentials.
- **Boundary:** This is the **only** package allowed to import the `vscode` module. It delegates all business logic to `packages/core` and renders structured events/state back to the user.

### 2. Aegus Application Layer (`packages/core`)
- **Responsibility:** Composes core services and infrastructure adapters, manages workspace sessions, routes typed commands/events, and coordinates the end-to-end engineering pipeline.
- **Boundary:** Must have zero dependency on `vscode`. Must be runnable in a standard Node.js process for headless testing, CLI usage, and CI verification.

### 3. Core Services
- **Responsibility:** Implement domain logic for each stage of the Aegus pipeline:
  - **Intelligence:** `project-scanner`, `project-graph`, `context-engine`, `change-intelligence`
  - **Planning & Runtime:** `task-engine`, `agent-runtime`
  - **Control & Verification:** `permission-engine`, `execution-engine`, `verification-engine`
  - **Continuity:** `memory-engine`
  - **Shared Contracts:** `contracts` (types, Zod schemas, error & event contracts)
- **Boundary:** Services communicate through typed contracts in `packages/contracts` and emit structured progress events. No service bypasses `permission-engine` or `execution-engine` to mutate the workspace.

### 4. Infrastructure Adapters
- **Responsibility:** Encapsulate external I/O and specialized parsers:
  - `provider-adapters`: Stateless communication with LLM APIs.
  - `language-analyzers`: Language-specific AST and dependency parsing.
  - `storage`: Local-first persistence of project snapshots, task graphs, memory, and audit records.
  - `telemetry`: Local structured logging, diagnostics, and trace collection.
- **Boundary:** `provider-adapters` must never read or modify workspace files directly. `language-analyzers` must operate deterministically and offline.

### 5. Local Workspace and Storage
- **Responsibility:** The developer's repository on disk and Aegus's local `.aegus/` / app-local storage directory.
- **Boundary:** All workspace reads and writes are strictly confined to authorized workspace roots. Secret files and credentials are excluded from indexing and context.

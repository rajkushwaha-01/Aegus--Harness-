# Package Boundaries

Every package in Aegus has a single, well-defined responsibility and strict dependency rules. Cross-package communication uses typed interfaces and Zod schemas defined in `@aegus/contracts`.

---

## Global Architectural Invariants

1. **Only `apps/vscode` can directly import the VS Code API (`vscode`).**
2. **Core packages (`packages/*`) must remain independent of VS Code** and runnable in Node.js.
3. **Project Scanner must work without an LLM** and without network access.
4. **Provider adapters must not modify workspace files** or execute shell commands.
5. **Agent Runtime must request all side-effecting operations through Execution Engine.**
6. **Execution Engine must consult Permission Engine** before performing any file write, delete, or command execution.
7. **Verification Engine must independently evaluate results** using deterministic tools and evidence, never trusting agent self-reports.

---

## Package Directory

### `apps/vscode`
- **Role:** VS Code extension host.
- **Owns:** Extension activation, command registration, UI views, workspace adapter, `SecretStorage` integration.
- **Must Not:** Contain core scanning, graph, planning, permission, or verification logic.

### `packages/contracts`
- **Role:** Shared domain types, Zod validation schemas, error definitions, and event contracts.
- **Owns:** Canonical data models (`ProjectSnapshot`, `ProjectGraph`, `TaskNode`, `ExecutionRequest`, `PermissionDecision`, `VerificationReport`, etc.).
- **Must Not:** Contain business logic, I/O, or dependencies on other `@aegus/*` packages.

### `packages/core`
- **Role:** Application layer and service orchestration.
- **Owns:** Dependency injection/wiring of services, session lifecycle, high-level workflow coordination.
- **Must Not:** Import `vscode` or implement low-level parsing/filesystem/provider details directly.

### `packages/project-scanner`
- **Role:** Deterministic workspace discovery and classification.
- **Owns:** Directory traversal, `.gitignore`/exclusion filtering, file classification, deterministic language and framework evidence collection.
- **Must Not:** Call LLMs, make network requests, or mutate workspace files.

### `packages/project-graph`
- **Role:** In-memory and serializable representation of project architecture.
- **Owns:** Nodes (files, modules, packages, entrypoints, configs), edges (imports, exports, dependencies), and graph query APIs.
- **Must Not:** Perform raw filesystem scanning or LLM calls.

### `packages/language-analyzers`
- **Role:** Language-specific AST parsing and symbol/dependency extraction.
- **Owns:** Pluggable deterministic analyzers (starting with TypeScript/JavaScript) that extract imports, exports, symbols, and structural metadata.
- **Must Not:** Depend on `vscode`, LLMs, or mutate files.

### `packages/context-engine`
- **Role:** Architecture-aware context assembly.
- **Owns:** Selecting minimal, high-signal context slices from `project-graph`, `memory-engine`, and `change-intelligence` within token/size budgets.
- **Must Not:** Execute commands or modify workspace files.

### `packages/task-engine`
- **Role:** Engineering Task Graph management.
- **Owns:** Task decomposition models, dependency DAGs, task state transitions, and readiness checks.
- **Must Not:** Execute tools directly or call LLM APIs directly without going through `agent-runtime`.

### `packages/agent-runtime`
- **Role:** Controlled reasoning and action-request loop.
- **Owns:** Coordinating prompts via `provider-adapters`, interpreting structured tool/operation proposals, and submitting requests to `execution-engine`.
- **Must Not:** Bypass `execution-engine` to touch the filesystem or terminal.

### `packages/provider-adapters`
- **Role:** Multi-provider LLM integration layer.
- **Owns:** Provider-independent request/response normalization, streaming adapters, token accounting, and rate/error normalization.
- **Must Not:** Modify workspace files, run terminal commands, or embed workflow/task logic.

### `packages/permission-engine`
- **Role:** Security policy evaluation and approval gating.
- **Owns:** Evaluating workspace boundaries, path exclusions, command allowlists/rules, and determining whether an operation is allowed, denied, or requires explicit user approval.
- **Must Not:** Execute operations itself.

### `packages/execution-engine`
- **Role:** Controlled workspace and command execution.
- **Owns:** Executing approved file reads/writes/patches and bounded terminal commands, enforcing timeouts, capturing outputs, and recording audit events.
- **Must Not:** Execute any mutating or terminal operation without an explicit `PermissionDecision` from `permission-engine`.

### `packages/verification-engine`
- **Role:** Independent verification and evidence generation.
- **Owns:** Running builds, type checks, linters, test suites, and structural assertions (via `execution-engine`) to produce verifiable pass/fail evidence.
- **Must Not:** Accept unverified agent claims as proof of completion.

### `packages/change-intelligence`
- **Role:** Diff and impact analysis.
- **Owns:** Computing file diffs, mapping changed symbols/files onto `project-graph` to identify impacted dependents, and detecting architectural drift.
- **Must Not:** Modify files or call LLMs for basic diff/graph impact computation.

### `packages/memory-engine`
- **Role:** Transparent local project memory.
- **Owns:** Recording architectural notes, engineering decisions, recurring patterns, and verified outcomes in human-inspectable local formats.
- **Must Not:** Store unencrypted secrets or sync silently to external services.

### `packages/storage`
- **Role:** Local-first persistence adapter.
- **Owns:** Reading/writing versioned, Zod-validated snapshots, task states, audit logs, and memory artifacts to local storage.
- **Must Not:** Contain domain logic or transmit data over the network.

### `packages/telemetry`
- **Role:** Local structured logging, diagnostics, and progress events.
- **Owns:** Event emitters, structured log formatting, and performance timing instrumentation.
- **Must Not:** Exfiltrate source code, secrets, or unapproved remote telemetry.

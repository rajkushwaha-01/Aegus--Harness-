# Security Policy

**Aegus** is designed as a controlled, local-first software engineering control plane. Security and operational safety are foundational architectural requirements, not afterthoughts.

> **Current Status:** Aegus is in **Phase 0 (Project Initialization & Engineering Foundation)**. The permission engine, execution engine, and provider adapters are not yet implemented. This document defines the security principles and invariants that all future phases must enforce.

---

## Security Principles

### 1. Local-First Data Handling
- Project analysis, indexing, graph construction, and memory persistence run locally on the developer's machine.
- Aegus does not require a remote backend or cloud indexing service.
- Source code and project metadata are never transmitted externally unless the user explicitly invokes an AI provider action.

### 2. Secret and Credential Exclusion
- Never commit API keys, tokens, passwords, private keys, or `.env` files to the repository.
- Future project scanners and context engines must exclude secret-bearing files (e.g., `.env`, `.pem`, `.key`, credential stores) from indexing and prompt context by default.
- Provider API keys must be stored using secure platform mechanisms (such as VS Code's `SecretStorage`), never in plain-text configuration files or workspace storage.

### 3. Workspace Boundary Enforcement
- All file discovery, reading, and modification operations must be strictly scoped to the active workspace root(s).
- Path traversal outside the workspace (e.g., via `..` segments or symlinks pointing outside the workspace) must be rejected.

### 4. Controlled Execution
- AI agents and runtimes must never have direct, raw access to the filesystem or shell.
- Every side-effecting operation must be requested through the **Execution Engine**, which must consult the **Permission Engine** before execution.

### 5. Explicit Approvals for Modifications
- File creation, modification, deletion, and command execution require explicit policy evaluation and user approval according to the active permission mode.
- Destructive or high-impact operations must always require explicit user confirmation.

### 6. No Unrestricted Terminal Execution
- Arbitrary, unapproved shell execution is prohibited.
- Terminal commands must be structured, inspectable, workspace-scoped, and subject to permission rules and timeout limits.

### 7. No Silent Network Access
- Core analysis packages (such as `project-scanner`, `project-graph`, and `language-analyzers`) must operate completely offline.
- Outbound network requests are permitted only through explicit provider adapters or user-initiated actions, and must be observable.

### 8. Auditability of Operations
- Permission decisions, file modifications, command executions, and verification runs must produce structured, traceable logs and evidence stored locally.

---

## Reporting a Vulnerability

If you discover a security issue in Aegus:

1. **Do not** open a public GitHub issue with exploit details or sensitive information.
2. Report the vulnerability privately through GitHub Security Advisories on the repository once hosted, or contact the maintainers directly through the repository's private security channel.
3. Include a clear description of the issue, reproduction steps, affected packages, and potential impact.

We will acknowledge receipt, investigate the report, and coordinate a fix before public disclosure.

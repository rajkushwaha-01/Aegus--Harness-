# Aegus Product Vision

## Vision Statement

**Aegus** is an open-source, local-first AI-assisted software engineering control plane for Visual Studio Code. Its purpose is to make AI-assisted software development **structured, understandable, controlled, and verifiable**.

Rather than treating AI as an autonomous black box or an unstructured chat sidebar, Aegus models the software project itself, structures engineering work into explicit task graphs, mediates every workspace side effect through permissioned execution, and independently verifies results before accepting changes.

---

## Problem Statement

Modern AI coding assistants often fail on real-world software engineering tasks for structural reasons:

1. **Fragile, ad-hoc context** — Assistants frequently guess project structure by reading a handful of files or relying on lossy vector search, missing architectural boundaries and dependency relationships.
2. **Unstructured execution** — Multi-step engineering work is handled as a single conversational loop without explicit task decomposition, dependency tracking, or rollback points.
3. **Weak operational control** — Tools often execute shell commands or edit files with coarse or unclear permissions, creating risk for developers working on production codebases.
4. **Self-graded verification** — The same model that writes code often declares it "working" without independent test execution, type checking, or diff impact analysis.
5. **Provider lock-in & opaque memory** — Many tools tie workflows to a single model vendor and hide project memory behind proprietary cloud services.

---

## Target Users

- **Professional software engineers and technical leads** working in multi-file, multi-package TypeScript/JavaScript and full-stack repositories who need architectural fidelity and predictable execution.
- **Open-source maintainers and teams** who want transparent, auditable, local-first AI workflows without mandatory cloud indexing or vendor lock-in.
- **Developers building safety-critical or regulated software** who require explicit permission gates, workspace boundary enforcement, and verifiable evidence for every AI-assisted change.

---

## Product Principles

1. **Deterministic understanding before LLM reasoning** — Language detection, framework identification, file classification, and dependency extraction must be grounded in deterministic evidence first.
2. **Control plane over chat** — The primary abstraction is a structured engineering pipeline (`Project Intelligence → Engineering Task Graph → Controlled Execution → Change Intelligence → Verification Evidence`), not an open-ended chat transcript.
3. **Explicit permissions and workspace boundaries** — No agent or provider may silently modify files, escape the workspace, or run unrestricted terminal commands.
4. **Independent verification** — Verification is a separate subsystem that evaluates actual build, lint, test, and diff evidence rather than trusting agent self-reports.
5. **Local-first and transparent** — Project graphs, snapshots, task states, and engineering memory live locally in inspectable formats.
6. **Provider independence** — Core engineering intelligence and workflows are decoupled from any specific LLM vendor.

---

## Differentiation

| Dimension | Generic AI Chat Extension | Aegus Control Plane |
| :--- | :--- | :--- |
| **Project Understanding** | Ad-hoc file reads / heuristic search | Deterministic scanner + typed Project Graph |
| **Workflow Structure** | Unbounded conversational loop | Dependency-aware Engineering Task Graph |
| **Execution Safety** | Direct tool calls or coarse toggles | Execution Engine gated by Permission Engine |
| **Verification** | Agent self-assessment | Independent Verification Engine + evidence |
| **Provider Strategy** | Often single-vendor or tightly coupled | Multi-provider, stateless provider adapters |
| **Data & Memory** | Cloud-hosted or opaque | Local-first, inspectable snapshots & memory |

---

## Long-Term Product Direction

Aegus starts in **Visual Studio Code** with **Project Intelligence** as its first implemented capability. Over successive phases, it will layer:

1. **Phase 1: Project Intelligence** — Deterministic scanning, language/framework analyzers, and a persistent Project Graph.
2. **Phase 2: Engineering Task Graph & Context Engine** — Architecture-aware context assembly and structured task decomposition.
3. **Phase 3: Controlled Execution & Provider Independence** — Permission Engine, Execution Engine, and multi-provider adapters.
4. **Phase 4: Change Intelligence & Independent Verification** — Impact analysis, drift detection, and evidence-backed verification.
5. **Phase 5: Local Project Memory & VS Code Control Plane UI** — Transparent engineering memory and rich VS Code views.

Because the core engine is strictly decoupled from VS Code, Aegus can later support additional editors, CLI runners, or CI verification workflows without rewriting its core intelligence.

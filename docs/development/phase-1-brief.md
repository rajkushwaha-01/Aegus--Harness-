# Phase 1 Implementation Brief: Project Intelligence

**Prerequisites:** Phase 0 complete; `pnpm` installed and enabled (`corepack enable` or `npm install -g pnpm`).

---

## Goal

Implement Aegus's deterministic **Project Intelligence** pipeline so that Aegus can scan a local repository, detect languages and frameworks with concrete evidence, parse TypeScript/JavaScript ASTs, build a queryable Project Graph, and persist a Zod-validated `ProjectSnapshot`—all **without an LLM** and **without VS Code**.

---

## Scope of Phase 1

### Packages to Implement First
1. **`packages/contracts`**
   - Add `zod` as a dependency.
   - Define schemas and inferred TypeScript types for:
     - `WorkspaceInfo`, `ScannedFile`, `FileRole`
     - `LanguageSummary`, `FrameworkDetection` (with `evidence` array)
     - `ModuleAnalysis` (imports, exports, unresolved imports)
     - `ProjectGraph` (nodes, edges) and `ProjectSnapshot` (versioned)
     - `ScanProgressEvent` and structured `AegusError` types
2. **`packages/project-scanner`**
   - Implement workspace root discovery, `.gitignore` and default exclusion filtering, and secret-file exclusion (`.env*`, `*.pem`, `*.key`).
   - Implement deterministic language detection and framework detection (Node.js, TypeScript, React, Vite, Express) backed by manifest/config evidence.
3. **`packages/language-analyzers`**
   - Implement a TypeScript/JavaScript analyzer (using the `typescript` compiler API) to extract static imports, re-exports, and top-level exports.
4. **`packages/project-graph`**
   - Build the directed graph from scanned files and analyzer outputs.
   - Resolve relative and `tsconfig.json` / workspace imports; record unresolved imports explicitly.
   - Expose query methods: `getDependencies(file)`, `getDependents(file)`, `getEntrypoints()`, `findCycles()`.
5. **`packages/storage`**
   - Implement local JSON snapshot read/write with schema version validation via `@aegus/contracts`.

### Fixtures & Verification
- Populate `fixtures/react-vite`, `fixtures/node-express`, and `fixtures/mern` with minimal, realistic project files.
- Add unit tests for filtering, language/framework detection, AST extraction, and graph queries.
- Add integration tests in `tests/` that scan each fixture end-to-end and assert exact graph and snapshot outputs.

---

## Explicit Out-of-Scope for Phase 1
- No LLM calls or `provider-adapters` implementation.
- No `agent-runtime`, `task-engine`, `permission-engine`, or `execution-engine`.
- No `apps/vscode` UI or VS Code API usage.
- No workspace file mutation by the scanner.

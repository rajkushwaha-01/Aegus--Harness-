# Project Intelligence Pipeline

**Project Intelligence** is the first implementation priority of Aegus (Phase 1). Its goal is to construct an accurate, deterministic, queryable model of a software project before any AI reasoning or task planning occurs.

---

## Core Principle: Deterministic Evidence Before LLM

Language identification, framework detection, package topology, and dependency graphs **must** be derived from deterministic evidence on disk—not LLM guesses.

Deterministic analysis provides:
- **Reproducibility:** Running the scanner twice on the same commit produces the same graph.
- **Speed & Offline Operation:** Zero network latency, zero token cost, works completely offline.
- **Honesty:** Unknown or unsupported constructs are explicitly flagged rather than hallucinated.
- **Verifiability:** Every detected framework or dependency can cite the exact file(s) and evidence that produced it.

LLMs may later *summarize* or *reason over* the Project Graph, but they do not replace the deterministic scanner.

---

## Pipeline Stages

```text
Workspace Discovery
        │
        ▼
  File Filtering
        │
        ▼
Language Detection
        │
        ▼
Framework Detection
        │
        ▼
   AST Analysis
        │
        ▼
Dependency Extraction
        │
        ▼
   Project Graph
        │
        ▼
Snapshot Persistence
```

### 1. Workspace Discovery
- Identify workspace root(s) and repository boundaries (e.g., `.git`, `package.json`, `pnpm-workspace.yaml`).
- Detect monorepo vs. single-package layouts.
- Enforce workspace boundary checks (reject symlinks or paths escaping the root).

### 2. File Filtering
- Respect `.gitignore` rules and default ignore patterns (`node_modules/`, `dist/`, `build/`, `.git/`, coverage, caches).
- Exclude secret-bearing or sensitive files (`.env*`, `*.pem`, `*.key`) from content analysis.
- Classify remaining files by role (source, test, config, documentation, asset).

### 3. Language Detection
- Identify languages deterministically using file extensions, shebangs, and configuration files (e.g., `tsconfig.json`, `package.json`).
- Report file counts, byte/line metrics, and any unsupported or unrecognized extensions honestly.

### 4. Framework Detection
- Inspect manifest files (`package.json` dependencies/devDependencies), config files (`vite.config.*`, `next.config.*`, `tsconfig.json`), and entry patterns to identify frameworks and runtimes (e.g., React, Vite, Express, Node.js, TypeScript).
- Attach concrete evidence records (file path + matched signal) to every detected framework.

### 5. AST Analysis
- Route supported source files to `packages/language-analyzers`.
- Parse files into ASTs (starting with TypeScript/JavaScript via the TypeScript compiler API or dedicated parser) to extract modules, imports, exports, and top-level declarations without executing user code.

### 6. Dependency Extraction
- Resolve internal module-to-module imports (handling path aliases, `tsconfig.json` paths, relative imports, and workspace packages).
- Separate internal dependencies from external third-party package dependencies.
- Record unresolved imports explicitly rather than silently dropping them.

### 7. Project Graph
- Assemble nodes (packages, files, modules, configs, external dependencies) and directed edges (`imports`, `dependsOn`, `configures`, `tests`) in `packages/project-graph`.
- Support fast queries: dependents/dependencies of a file, module boundaries, entrypoints, and cycle detection.

### 8. Snapshot Persistence
- Serialize the Project Graph and scan metadata into a versioned, Zod-validated `ProjectSnapshot` via `packages/storage`.
- Support incremental re-scans by comparing file hashes/timestamps in future iterations.

---

## Progress & Traceability

Each stage emits typed progress events (defined in `packages/contracts`) so the application layer and VS Code UI can report deterministic scan progress and surface any warnings or unsupported files transparently.

# `@aegus/language-analyzers`

Deterministic technology detection (Phase 3) and TypeScript/JavaScript AST source code intelligence (Phase 4) for Aegus.

## Exported APIs

- **`DeterministicTechnologyDetector`** (`TechnologyDetector`): Identifies languages, frameworks, declared libraries, package managers, build tools, and configurations from a `ScanResult` with concrete evidence records.
- **`TypeScriptSourceCodeAnalyzer`** (`SourceCodeAnalyzer`): Parses `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts` files from a `ScanResult` using the TypeScript Compiler API to extract imports, exports, symbols, React components/hooks, and static call relationships.

## Restrictions & Safety

- Operates completely offline without LLMs or network access.
- Reads only eligible files from `ScanResult` within approved workspace roots.
- Never executes user source code or package scripts.
- Never retains full source file contents in analysis results.

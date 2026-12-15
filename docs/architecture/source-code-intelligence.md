# Source Code Intelligence (AST Analysis)

Phase 4 adds deterministic, offline AST-based source code analysis to `@aegus/language-analyzers` using the **TypeScript Compiler API** (`ts.createSourceFile`).

---

## Architecture

- **`parser/typescript-ast-parser.ts`:** Parses `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts` into ASTs without executing code and captures syntax diagnostics.
- **`extractors/`:**
  - `import-extractor.ts`: Named, default, namespace, side-effect, dynamic `import()`, and CommonJS `require()` calls.
  - `export-extractor.ts`: Named, default, and re-exports (`export ... from`).
  - `symbol-extractor.ts`: Functions, arrow functions, classes, constructors, methods, interfaces, type aliases, enums, variables, and constants.
  - `call-extractor.ts`: Static intra-file call sites (`resolved`, `ambiguous`, `unresolved`).
- **`resolvers/import-resolver.ts`:** Conservative local resolution against `ScanResult.files` (relative paths, extension probing, `index.*`, `tsconfig.json` `baseUrl`/`paths`, Node built-ins, and external packages).
- **`analyzers/react-analyzer.ts`:** Conservative React component and custom hook classification using JSX + React import/extension/hook-call evidence.
- **`analyzers/source-code-analyzer.ts`:** `TypeScriptSourceCodeAnalyzer` orchestrating bounded-concurrency analysis, file-size limits, cancellation, and deterministic sorting.

---

## Known Limitations

- **Supported AST languages:** Only JavaScript and TypeScript (`.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts`) are parsed in Phase 4. All other extensions are explicitly reported in `unsupportedFiles`. *(Tree-sitter is evaluated as a future multi-language parser option and deferred until non-JS/TS ASTs are needed.)*
- **Call resolution:** Static call extraction resolves calls to local symbols within the same file; dynamic dispatch, callbacks, reflection, and cross-file interprocedural call graphs are not resolved.
- **No full type-checker program:** Uses `ts.createSourceFile` (single-file AST) rather than `ts.createProgram` to keep analysis fast, bounded, and isolated per file.

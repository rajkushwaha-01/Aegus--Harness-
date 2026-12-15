# Contributing to Aegus

Thank you for your interest in contributing to **Aegus**. Aegus is an open-source, local-first AI-assisted software engineering control plane. Because Aegus coordinates project analysis, task planning, controlled execution, and independent verification, code quality and architectural discipline are critical.

---

## Core Engineering Principles

1. **Every package must have a clearly defined responsibility.**
   Do not blur boundaries between packages. Refer to [docs/architecture/package-boundaries.md](docs/architecture/package-boundaries.md) before adding code or dependencies.
2. **Every public interface must be documented.**
   Exported types, functions, classes, and error contracts must include clear JSDoc/TSDoc comments explaining purpose, inputs, outputs, and failure modes.
3. **Runtime data validation will use Zod.**
   External inputs, persisted snapshots, provider responses, and cross-boundary payloads must be validated at runtime with Zod schemas rather than trusted via TypeScript type assertions.
4. **Important operations must produce traceable results.**
   Scans, execution steps, permission decisions, and verification runs should emit structured events or artifacts that can be inspected and audited.
5. **Tests must verify actual behavior.**
   Write tests against real fixtures and observable behavior. Do not write tests that merely assert mock calls or mirror implementation details.
6. **Unsupported functionality must be reported honestly.**
   If a language, framework, or operation is not supported or fails, return an explicit structured result or error. Never fabricate confidence or fall back silently.
7. **Avoid speculative abstractions and premature complexity.**
   Implement what the current phase requires. Do not introduce unused plugin systems, generic factories, or unrequested infrastructure.

---

## Technical Standards

### TypeScript Strict Mode

- All packages must extend [tsconfig.base.json](tsconfig.base.json).
- `strict: true`, `noUncheckedIndexedAccess: true`, and `exactOptionalPropertyTypes: true` are mandatory.
- Avoid `any`. Use `unknown` with explicit narrowing or Zod validation when handling untyped data.
- Prefer explicit return types on exported functions.

### Naming Conventions

- **Directories and files:** `kebab-case` (e.g., `project-scanner.ts`, `dependency-extractor.ts`).
- **Types, interfaces, classes, and Zod schemas (when paired):** `PascalCase` (e.g., `ProjectSnapshot`, `ScanResult`).
- **Functions, variables, and methods:** `camelCase`.
- **Constants:** `UPPER_SNAKE_CASE` for true compile-time constants.
- **Package names:** `@aegus/<package-name>` (e.g., `@aegus/contracts`, `@aegus/project-scanner`).

### Package Ownership and Dependency Boundaries

- Only `apps/vscode` may import the `vscode` API.
- All packages under `packages/` must remain independent of VS Code and runnable in a standard Node.js environment.
- Shared types and schemas belong in `packages/contracts`; do not create circular dependencies between packages.
- Do not add cross-package imports that violate the layered architecture in [docs/architecture/system-overview.md](docs/architecture/system-overview.md).

### Dependency Discipline

- **No unnecessary dependencies.** Before adding a third-party package, verify that it is actively maintained, well-typed, and strictly needed.
- Prefer standard Node.js APIs when they are sufficient and clear.
- All dependencies must be compatible with the MIT License.

### Error Handling Standards

- Never swallow errors silently (`catch {}` without handling or reporting is forbidden).
- Use typed, structured error objects or discriminated result unions for expected failure modes (e.g., unreadable files, invalid configs, denied permissions).
- Include actionable context (file path, operation, reason) without leaking secrets.

### Testing Expectations

- **Unit tests** must cover deterministic logic, parsers, validators, and edge cases.
- **Integration tests** must run against realistic fixtures in `fixtures/` (e.g., `react-vite`, `node-express`, `mern`).
- Tests must be deterministic, local-first, and runnable offline without requiring live LLM API keys.

### Documentation Requirements

- Update relevant architecture docs in `docs/architecture/` if a change alters package responsibilities or data flow.
- Record significant architectural choices as a new ADR in `docs/decisions/`.
- Keep `README.md` accurate to the current implementation state—never document unimplemented features as live.

---

## Security & Safety Rules

- **No secrets in source code.** Never commit API keys, tokens, credentials, or `.env` files.
- **No unapproved destructive operations.** Code that modifies workspace files or executes terminal commands must be routed through the planned permission and execution boundaries.
- **Respect workspace boundaries.** Tools must never read or write outside the authorized workspace without explicit permission.

---

## Git Commit Conventions

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): ...` — new capability or feature
- `fix(scope): ...` — bug fix
- `docs(scope): ...` — documentation changes
- `refactor(scope): ...` — code restructuring without behavior change
- `test(scope): ...` — adding or updating tests
- `chore(scope): ...` — build, configuration, or tooling updates

Examples:
- `docs(adr): add initial architectural decision records`
- `feat(project-scanner): implement deterministic file discovery`
- `test(fixtures): add react-vite workspace fixture`

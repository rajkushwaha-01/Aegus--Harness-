# Package Development

Aegus is organized as a **pnpm workspace** monorepo with strict TypeScript project references and explicit package boundaries.

---

## Package Resolution & Exports

Each implemented package under `packages/` and `apps/` defines:

- `package.json` with `"type": "module"`, `"main"`, `"types"`, and `"exports"` pointing to `./dist/index.js` and `./dist/index.d.ts`.
- `tsconfig.json` extending `../../tsconfig.base.json` with `"composite": true`, `"rootDir": "src"`, and `"outDir": "dist"`.
- Cross-package dependencies declared using `"workspace:*"`.

### Rules for Cross-Package Imports

1. **Always import via the package name** (e.g., `import { AegusApplication } from '@aegus/core'`).
2. **Never import another package's internal source paths** (e.g., `../../contracts/src/project.js` is forbidden).
3. **Only `apps/vscode` may import `vscode`.** Core packages must remain runnable in standard Node.js.
4. **No circular dependencies.** Current dependency DAG:
   - `@aegus/contracts` → *(no internal dependencies)*
   - `@aegus/telemetry` → *(no internal dependencies)*
   - `@aegus/core` → `@aegus/contracts`, `@aegus/telemetry`
   - `apps/vscode` → `@aegus/contracts`, `@aegus/core`, `@aegus/telemetry`

---

## Development vs. Build Resolution

- **Build (`pnpm build`):** Uses `tsc -b apps/vscode`, which follows `references` in `tsconfig.json` to compile `@aegus/contracts`, `@aegus/telemetry`, `@aegus/core`, and `apps/vscode` in topological order.
- **Tests (`pnpm test`):** `vitest.config.ts` maps `@aegus/*` package names to their `src/index.ts` entry points so tests run immediately against source files without requiring a prior build step.
- **Lint (`pnpm lint`):** `eslint.config.mjs` type-checks both package sources (`packages/*/tsconfig.json`, `apps/*/tsconfig.json`) and test files (`tsconfig.test.json`).

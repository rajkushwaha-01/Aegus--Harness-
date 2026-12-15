# Getting Started

This guide covers setting up the **Aegus** monorepo locally, building packages, running tests, and launching the VS Code extension in the Extension Development Host.

---

## Prerequisites

- **Node.js:** `>=22.0.0` (verified on `v24.19.0`)
- **pnpm:** `>=9.0.0` (managed via `corepack` or standalone installation)
- **Git**
- **Visual Studio Code:** `^1.90.0` (for running the Extension Development Host)

If `pnpm` is not available in your `PATH`, enable it via Corepack:

```bash
corepack enable
```

---

## Install Dependencies

```bash
pnpm install
```

*(If using Corepack without global shims enabled, prefix commands with `corepack pnpm`.)*

---

## Build, Typecheck, Lint, and Test

Run all workspace checks from the repository root:

```bash
pnpm build       # Compiles packages and apps/vscode via TypeScript project references
pnpm typecheck   # Runs tsc --noEmit across all implemented packages
pnpm lint        # Runs ESLint with strict type-checked rules
pnpm test        # Runs Vitest unit and smoke tests
pnpm format:check
```

To remove build artifacts:

```bash
pnpm clean
```

---

## Launching the VS Code Extension

1. Build the monorepo first so `apps/vscode/dist/extension.js` and workspace `dist/` outputs exist:
   ```bash
   pnpm build
   ```
2. Open the repository folder in Visual Studio Code:
   ```bash
   code .
   ```
3. Press **F5** (or run **Debug: Start Debugging** with an Extension Host launch configuration, or run `code --extensionDevelopmentPath=./apps/vscode` from the repository root) to open a new **Extension Development Host** window.
4. In the Extension Development Host window, open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run:
   - `Aegus: Open Dashboard`
   - `Aegus: Show Status`
   - `Aegus: Show Architecture`
5. Inspect logs in the **Output** panel under the **Aegus** channel.

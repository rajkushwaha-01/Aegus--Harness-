# Aegus Fixture Projects

These sample repositories are used for deterministic integration testing and benchmarking of `@aegus/project-scanner`.

> **Safety Notice:** Any `.env` or credential-shaped files in these fixtures contain **non-secret placeholder strings only** and exist solely to verify that the scanner's safety filter excludes them from content hashing.

---

## Fixtures

### 1. `react-vite/`
- Standard frontend application layout (`src/App.tsx`, `src/main.tsx`, `src/components/Header.tsx`, `vite.config.ts`, `tsconfig.json`).
- Includes `.gitignore` (`dist/`, `*.log`) and a placeholder `.env.local` that must be excluded by the safety filter.

### 2. `node-express/`
- Backend API service layout (`src/server.ts`, `src/routes/health.ts`, `src/middleware/error-handler.ts`, `tsconfig.json`).
- Includes `.gitignore` (`dist/`, `coverage/`) and a nested `logs/` directory ignored via `.gitignore`.

### 3. `mern/`
- Multi-package workspace layout (`client/` and `server/` subdirectories, each with its own `package.json`, source files, and nested `.gitignore`).
- Verifies nested `.gitignore` scoping, multi-level directories, and safety exclusions.

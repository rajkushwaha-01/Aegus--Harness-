# Scanner Testing

`@aegus/project-scanner` is tested with **Vitest** against temporary directories, mocked filesystem races, and realistic fixture repositories under `fixtures/`.

---

## Test Suites

- **Filtering (`packages/project-scanner/src/filtering/filtering.test.ts`):**
  - Built-in directory exclusions without substring false positives (`dist` vs `distribute.ts`).
  - Aegus internal exclusions (`.aegus/cache`, `.aegus/logs`, `*.aegus-scan.json`).
  - Root and nested `.gitignore` rules, directory patterns (`logs/`), and negation (`!keep.tmp`).
  - Safety filter rules for `.env`, `.env.local`, `*.pem`, `*.key`, `id_rsa*`, and `credentials.json`.
- **Metadata & Hashing (`packages/project-scanner/src/metadata/file-metadata.test.ts`):**
  - Normalized extension extraction, byte size, and SHA-256 hashing for regular and empty files.
  - Oversized file skipping (`status: 'skipped'`, `sha256: null`).
  - Mid-hash file modification detection (`FILE_CHANGED_DURING_SCAN`) and missing-file handling (`FILE_READ_FAILED`).
- **Discovery, Coordinator & Fixtures (`packages/project-scanner/src/scanner/workspace-scanner.test.ts`):**
  - Single/multiple/missing/file workspace root validation.
  - Nested/empty/hidden files, `maxDepth`, `maxFiles`, symlink skipping, and cancellation.
  - Concurrent scan isolation.
  - End-to-end fixture scans (`fixtures/react-vite`, `fixtures/node-express`, `fixtures/mern`).
  - 500-file synthetic repository scan with bounded concurrency.

---

## Running Scanner Tests

```bash
pnpm test
```

*(Or `corepack pnpm test` if `pnpm` is not shimmed globally.)*

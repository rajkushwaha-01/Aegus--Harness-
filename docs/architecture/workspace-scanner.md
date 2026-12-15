# Workspace Scanner Architecture

`@aegus/project-scanner` implements deterministic, offline, LLM-free filesystem discovery and integrity hashing for one or more workspace roots.

---

## Scanner Pipeline

```text
ScanInput (Zod-validated)
        │
        ▼
Workspace Discovery (resolve, stat, R_OK, realpath, deduplicate)
        │
        ▼
Async File Walker (readdir withFileTypes, no symlink traversal, depth/file limits)
        │
        ├──► Ignore Engine (built-in dirs → Aegus paths → nested .gitignore → user exclude/include)
        └──► Safety Filter (sensitive credential files excluded from content hashing)
        │
        ▼
Bounded-Concurrency Metadata & Streaming SHA-256 Hasher
        │
        ▼
ScanReporter (deterministic path sorting, statistics, warnings)
        │
        ▼
ScanResult (Zod-validated)
```

---

## Ignore Precedence

1. **Built-in directory exclusions** (exact directory name match): `node_modules`, `.git`, `dist`, `build`, `coverage`, `.next`, `.nuxt`, `vendor`, `.venv`, `__pycache__`.
2. **Aegus-specific exclusions**: `.aegus/cache`, `.aegus/logs`, `*.aegus-scan.json`.
3. **Repository `.gitignore` rules**: Root and nested `.gitignore` files scoped to their directory, supporting `#` comments, trailing `/` directory patterns, leading `/` anchored patterns, `*`, `**`, `?`, and `!` negation.
4. **User-configured `exclude` / `include` patterns** from `ScanInput`.

---

## Safety Exclusions

The `SafetyFilter` runs on every non-ignored file before metadata/hash collection. Default sensitive patterns:

- `.env`, `.env.*`
- `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`
- `id_rsa*`, `credentials.json`, `.npmrc`, `.pypirc`

Excluded files are never read or hashed; a `SENSITIVE_FILE_EXCLUDED` info warning is recorded without exposing file contents.

---

## Error Handling & Cancellation

- **Invalid inputs or unreachable workspace roots** produce `status: 'failed'` with a structured error warning (or throw `ScannerError` if called via `discoverWorkspaceRoots`).
- **Per-directory or per-file failures** (unreadable directories, missing files, files changing mid-hash, oversized files) emit warnings and mark individual files as `skipped` or `failed` without aborting the rest of the scan, resulting in `status: 'partial'` when failures or `maxFiles` limits occur.
- **Cancellation** via `scanner.cancel(scanId)` or an `AbortSignal` aborts directory walking and streaming hash operations cleanly and returns `status: 'cancelled'`.

---

## Known Limitations

- **`.gitignore` edge cases:** Character classes (`[a-z]`), escaped leading `#` or `!` (`\#`, `\!`), and global `~/.gitignore` / `.git/info/exclude` are not supported in Phase 2.
- **Symlinks:** Symbolic links are skipped and never followed by default.
- **No semantic analysis:** Language detection, framework detection, AST parsing, and dependency graphs are intentionally deferred to later phases.

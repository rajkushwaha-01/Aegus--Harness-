# Technology Detection Architecture

`@aegus/language-analyzers` implements deterministic, offline, LLM-free detection of programming languages, frameworks, declared libraries, package managers, build tools, and project configurations from a `ScanResult`.

---

## Detection Pipeline

1. **Input Validation:** Validates `TechnologyDetectionInput` (`scanResult`, `workspaceId`, `maxManifestBytes`) using Zod.
2. **Safe Manifest Reading:** `SafeFileReader` reads only `analyzed` files from `ScanResult.files`, enforces workspace-root path containment and `maxManifestBytes` (default 512 KiB), and caches file contents within the detection run.
3. **Manifest Parsing:**
   - `package.json` (`dependencies`, `devDependencies`, `peerDependencies`, `packageManager`)
   - Python (`requirements*.txt`, `pyproject.toml`, `Pipfile`)
   - Java (`pom.xml`, `build.gradle`, `build.gradle.kts`)
   - Rust / Go / Ruby / PHP / .NET (`Cargo.toml`, `go.mod`, `Gemfile`, `composer.json`, `*.csproj`)
   - Malformed manifests emit `MALFORMED_MANIFEST` warnings without crashing detection.
4. **Registry-Driven Rule Evaluation:** `TechnologyRegistry` evaluates declarative rules in `detection-rules.ts` and aggregates deduplicated evidence via `EvidenceCollector`.
5. **Heuristic Confidence Scoring:** `calculateHeuristicConfidence` scores `[0, 0.98]` deterministically based on evidence type weights and independent signal counts.

---

## Evidence & Confidence Model

- Every detection cites concrete `DetectionEvidence` (`sourcePath`, `evidenceType`, `description`, `observedValue`).
- **Base weights:** `lockfile` (`0.55`), `configuration_file` (`0.45`), `manifest_dependency` (`0.45`), `dev_dependency` (`0.35`), `file_extension` (`0.40`–`0.65` by file count), `source_pattern` (`0.25`).
- **Multi-signal bonus:** `+0.15` per additional distinct `evidenceType` and `+0.05` per additional distinct `sourcePath` (capped at `0.98`).
- **Declared vs. Verified Usage:** All Phase 3 library detections carry `usageStatus: 'declared_only'` because AST/import verification is deferred to Phase 4.
- **Language Ranking:** Only `'programming'` languages are eligible for `isPrimary: true`; JSON, YAML, Markdown, HTML, CSS, and SCSS are never ranked as primary programming languages.
- **Package Manager Ambiguity:** Multiple lockfiles in the same ecosystem set `ambiguous: true` and emit `AMBIGUOUS_PACKAGE_MANAGER`.

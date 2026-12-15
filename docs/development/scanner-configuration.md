# Scanner Configuration

`WorkspaceScanner.scan(input, options)` validates `input` at runtime using `ScanInputSchema` from `@aegus/contracts`.

---

## `ScanInput` Fields

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `workspaceRoots` | `string[]` | *(Required, min 1)* | Absolute or relative paths to workspace root directories. |
| `include` | `string[]` | `undefined` | Optional glob patterns restricting which non-ignored files are included. |
| `exclude` | `string[]` | `undefined` | Additional glob patterns to exclude. |
| `maxFiles` | `number` | `50000` | Maximum number of eligible files to discover before stopping with `partial` status. |
| `maxDepth` | `number` | `32` | Maximum directory recursion depth relative to each root. |
| `maxFileSizeBytes` | `number` | `10485760` (10 MiB) | Maximum file size eligible for SHA-256 hashing; larger files are marked `skipped` (`oversized`). |
| `concurrency` | `number` | `8` (max `64`) | Bounded worker concurrency for file stat and SHA-256 streaming. |
| `forceFullScan` | `boolean` | `false` | Reserved flag for future incremental snapshot caches. |

---

## `ScanResult` Output Schema

Every completed, partial, cancelled, or failed scan returns a `ScanResult` validated by `ScanResultSchema`:

- `scanId`: Unique scan identifier.
- `startedAt` / `completedAt`: ISO 8601 UTC timestamps.
- `workspaceRoots`: Resolved workspace root paths.
- `files`: Sorted array of `ScannedFile` (`relativePath`, `name`, `extension`, `sizeBytes`, `modifiedAt`, `sha256`, `fileType`, `status`).
- `directories`: Sorted array of `ScannedDirectory` (`relativePath`, `name`, `depth`).
- `statistics`: `ScanStatistics` (`filesDiscovered`, `filesAnalyzed`, `filesSkipped`, `filesExcluded`, `directoriesDiscovered`, `bytesAnalyzed`, `durationMs`).
- `warnings`: Array of `ScanWarning` (`code`, `message`, `path`, `severity`).
- `status`: `'completed' | 'partial' | 'failed' | 'cancelled'`.

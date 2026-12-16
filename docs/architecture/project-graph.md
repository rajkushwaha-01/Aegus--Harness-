# Project Graph Engine

`@aegus/project-graph` builds a deterministic, in-memory, queryable structural model of a repository from `ScanResult`, `TechnologyDetectionResult`, and `SourceAnalysisResult`.

---

## Node & Edge Model

- **Node Types:** `WORKSPACE`, `DIRECTORY`, `FILE`, `SYMBOL`, `PACKAGE`, `CONFIGURATION`
- **Edge Types:** `CONTAINS`, `IMPORTS`, `EXPORTS`, `RE_EXPORTS`, `DEFINES`, `CALLS`, `DEPENDS_ON`, `CONFIGURES`
- **Portable IDs:** Node and edge IDs use normalized relative paths and workspace labels (no machine-specific absolute paths or source-code contents).

---

## Algorithms & Analyses

- **Circular Dependency Detection:** Tarjan's Strongly Connected Components (`findStronglyConnectedComponents`) over `FILE` nodes and `IMPORTS` / `RE_EXPORTS` edges. Multi-file cycles are reported once per SCC.
- **Topological Sort:** Kahn's algorithm (`topologicalSort`) for deterministic DAG ordering and cycle detection.
- **Connectivity Analysis:** Undirected BFS over `FILE` dependency edges, distinguishing genuinely isolated analyzed files from files outside the JS/TS AST scope (`outsideAnalysisScopeFileIds`), plus unreferenced non-exported symbols.
- **Change Impact Analysis:** Reverse BFS (`analyzeNodeImpact`) computing direct and transitive dependents, affected modules, and max depth, explicitly labeled `statically_estimated_not_runtime_guaranteed`.

---

## Relationship Limitations

- Only statically resolved calls (`resolutionStatus === 'resolved'`) become `CALLS` edges; ambiguous or dynamic calls are excluded.
- Unresolved local imports emit `UNRESOLVED_LOCAL_IMPORT` warnings rather than fabricated edges.
- Cross-file type-checker resolution and SQLite persistence are deferred to later phases.

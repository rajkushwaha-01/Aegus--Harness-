export { WorkspaceScanner, type ProjectScanner } from './scanner/workspace-scanner.js';

export {
  ScanCoordinator,
  DEFAULT_CONCURRENCY,
  DEFAULT_MAX_DEPTH,
  DEFAULT_MAX_FILES,
  DEFAULT_MAX_FILE_SIZE_BYTES,
  type ScanExecutionOptions,
} from './scanner/scan-coordinator.js';

export {
  BUILTIN_EXCLUDED_DIRECTORIES,
  AEGUS_EXCLUDED_PATHS,
  DEFAULT_SENSITIVE_PATTERNS,
} from './filtering/exclusion-rules.js';

export { SafetyFilter, type SafetyFilterDecision } from './filtering/safety-filter.js';

export {
  IgnoreEngine,
  parseGitignoreContent,
  type GitignoreScope,
  type IgnoreEvaluation,
} from './filtering/ignore-engine.js';

export { discoverWorkspaceRoots } from './discovery/workspace-discovery.js';

export { ScannerError } from './utils/error-utils.js';

export type { ScanProgressCallback, ScanProgressInfo } from './types/internal-types.js';

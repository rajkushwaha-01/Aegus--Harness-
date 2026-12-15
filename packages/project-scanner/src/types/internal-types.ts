import type { ScanWarning } from '@aegus/contracts';

/**
 * Resolved and validated workspace root ready for traversal.
 */
export interface ValidatedWorkspaceRoot {
  readonly originalInput: string;
  readonly resolvedPath: string;
  readonly realPath: string;
  readonly label: string;
}

/**
 * Discovered file candidate awaiting metadata collection and hashing.
 */
export interface DiscoveredFileCandidate {
  readonly absolutePath: string;
  readonly rootRelativePath: string;
  readonly scopedRelativePath: string;
  readonly name: string;
  readonly depth: number;
}

/**
 * Discovered directory entry recorded during traversal.
 */
export interface DiscoveredDirectoryEntry {
  readonly rootRelativePath: string;
  readonly scopedRelativePath: string;
  readonly name: string;
  readonly depth: number;
}

/**
 * Progress snapshot reported during an active scan.
 */
export interface ScanProgressInfo {
  readonly scanId: string;
  readonly phase: 'discovering' | 'analyzing' | 'finalizing';
  readonly filesDiscovered: number;
  readonly filesAnalyzed: number;
  readonly currentPath?: string;
}

export type ScanProgressCallback = (progress: ScanProgressInfo) => void;

/**
 * Result of walking a single validated workspace root.
 */
export interface WalkResult {
  readonly files: DiscoveredFileCandidate[];
  readonly directories: DiscoveredDirectoryEntry[];
  readonly warnings: ScanWarning[];
  readonly filesExcluded: number;
  readonly limitReached: boolean;
}

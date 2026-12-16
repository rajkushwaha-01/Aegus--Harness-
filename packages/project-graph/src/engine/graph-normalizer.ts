import type { ProjectGraphEdge, ProjectGraphNode } from '@aegus/contracts';
import {
  sortEdgesDeterministically,
  sortNodesDeterministically,
} from '../utils/deterministic-sort.js';

/**
 * Normalizes node and edge ordering for deterministic graph output.
 */
export function normalizeGraphEntities(params: {
  readonly nodes: readonly ProjectGraphNode[];
  readonly edges: readonly ProjectGraphEdge[];
}): {
  readonly nodes: ProjectGraphNode[];
  readonly edges: ProjectGraphEdge[];
} {
  return {
    nodes: sortNodesDeterministically(params.nodes),
    edges: sortEdgesDeterministically(params.edges),
  };
}

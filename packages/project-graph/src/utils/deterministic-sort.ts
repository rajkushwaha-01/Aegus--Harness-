import type { ProjectGraphEdge, ProjectGraphNode } from '@aegus/contracts';

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortNodesDeterministically(nodes: readonly ProjectGraphNode[]): ProjectGraphNode[] {
  return [...nodes].sort((a, b) => compareStrings(a.id, b.id));
}

export function sortEdgesDeterministically(edges: readonly ProjectGraphEdge[]): ProjectGraphEdge[] {
  return [...edges].sort((a, b) => compareStrings(a.id, b.id));
}

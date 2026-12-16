import type { ProjectGraphEdge, ProjectGraphNode } from '@aegus/contracts';

export interface GraphAdjacencyIndex {
  readonly nodeById: ReadonlyMap<string, ProjectGraphNode>;
  readonly outgoingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>;
  readonly incomingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>;
}

/**
 * Builds O(1) lookup adjacency indexes for nodes and edges.
 */
export function buildAdjacencyIndex(
  nodes: readonly ProjectGraphNode[],
  edges: readonly ProjectGraphEdge[]
): GraphAdjacencyIndex {
  const nodeById = new Map<string, ProjectGraphNode>();
  const outgoingById = new Map<string, ProjectGraphEdge[]>();
  const incomingById = new Map<string, ProjectGraphEdge[]>();

  for (const node of nodes) {
    nodeById.set(node.id, node);
    outgoingById.set(node.id, []);
    incomingById.set(node.id, []);
  }

  for (const edge of edges) {
    outgoingById.get(edge.sourceNodeId)?.push(edge);
    incomingById.get(edge.targetNodeId)?.push(edge);
  }

  return { nodeById, outgoingById, incomingById };
}

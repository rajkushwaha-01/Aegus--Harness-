import type {
  GraphEvidenceRecord,
  ProjectGraphEdge,
  ProjectGraphNode,
} from '@aegus/contracts';
import { findStronglyConnectedComponents } from '../algorithms/strongly-connected-components.js';
import type { CircularDependencyCycle } from '../models/graph-types.js';

/**
 * Detects circular file import/re-export cycles using Tarjan's strongly connected components.
 * Reports each multi-file cycle once rather than duplicating per-node cycles.
 */
export function findCircularDependencies(
  nodes: readonly ProjectGraphNode[],
  edges: readonly ProjectGraphEdge[]
): CircularDependencyCycle[] {
  const fileNodes = new Map<string, ProjectGraphNode>();
  for (const node of nodes) {
    if (node.type === 'FILE') {
      fileNodes.set(node.id, node);
    }
  }

  const adjacency = new Map<string, string[]>();
  const cycleEdges: ProjectGraphEdge[] = [];

  for (const edge of edges) {
    if (
      (edge.type === 'IMPORTS' || edge.type === 'RE_EXPORTS') &&
      fileNodes.has(edge.sourceNodeId) &&
      fileNodes.has(edge.targetNodeId)
    ) {
      const list = adjacency.get(edge.sourceNodeId) ?? [];
      list.push(edge.targetNodeId);
      adjacency.set(edge.sourceNodeId, list);
      cycleEdges.push(edge);
    }
  }

  const sccs = findStronglyConnectedComponents([...fileNodes.keys()], adjacency);
  const cycles: CircularDependencyCycle[] = [];

  for (const component of sccs) {
    if (component.length <= 1) {
      continue;
    }

    const memberSet = new Set(component);
    const evidence: GraphEvidenceRecord[] = [];
    for (const edge of cycleEdges) {
      if (memberSet.has(edge.sourceNodeId) && memberSet.has(edge.targetNodeId)) {
        evidence.push(...edge.evidence);
      }
    }

    const filePaths = component
      .map((id) => fileNodes.get(id)?.relativePath ?? id)
      .sort();

    cycles.push({
      cycleId: `cycle:${component.join('|')}`,
      nodeIds: component,
      filePaths,
      evidence,
    });
  }

  return cycles;
}

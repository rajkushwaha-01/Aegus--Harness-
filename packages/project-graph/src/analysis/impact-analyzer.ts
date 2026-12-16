import type {
  GraphEvidenceRecord,
  ProjectGraphEdge,
  ProjectGraphNode,
} from '@aegus/contracts';
import type { ImpactAnalysisResult, ImpactedItem } from '../models/graph-types.js';

const IMPACT_EDGE_TYPES = new Set(['IMPORTS', 'RE_EXPORTS', 'CALLS', 'EXPORTS']);

/**
 * Computes statically estimated change impact using deterministic reverse BFS.
 * Explicitly labels results as statically estimated, not runtime guaranteed.
 */
export function analyzeNodeImpact(
  targetNodeId: string,
  nodeById: ReadonlyMap<string, ProjectGraphNode>,
  incomingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>
): ImpactAnalysisResult | undefined {
  const target = nodeById.get(targetNodeId);
  if (!target) {
    return undefined;
  }

  const visitedDepth = new Map<string, number>([[targetNodeId, 0]]);
  const evidenceByNode = new Map<string, GraphEvidenceRecord[]>();
  const queue: string[] = [targetNodeId];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (currentId === undefined) {
      break;
    }
    const currentDepth = visitedDepth.get(currentId) ?? 0;

    const incoming = [...(incomingById.get(currentId) ?? [])].sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    for (const edge of incoming) {
      if (!IMPACT_EDGE_TYPES.has(edge.type)) {
        continue;
      }
      const dependentId = edge.sourceNodeId;
      if (!nodeById.has(dependentId)) {
        continue;
      }

      const existingEv = evidenceByNode.get(dependentId) ?? [];
      existingEv.push(...edge.evidence);
      evidenceByNode.set(dependentId, existingEv);

      if (!visitedDepth.has(dependentId)) {
        visitedDepth.set(dependentId, currentDepth + 1);
        queue.push(dependentId);
      }
    }
  }

  const directDependents: ImpactedItem[] = [];
  const transitiveDependents: ImpactedItem[] = [];
  const relatedSymbols: ProjectGraphNode[] = [];
  const affectedModules: ProjectGraphNode[] = [];
  let maxDepth = 0;

  for (const [nodeId, depth] of visitedDepth.entries()) {
    if (depth === 0) {
      continue;
    }
    const node = nodeById.get(nodeId);
    if (!node) {
      continue;
    }
    if (depth > maxDepth) {
      maxDepth = depth;
    }

    const item: ImpactedItem = {
      node,
      depth,
      evidence: evidenceByNode.get(nodeId) ?? [],
    };

    if (depth === 1) {
      directDependents.push(item);
    } else {
      transitiveDependents.push(item);
    }

    if (node.type === 'SYMBOL') {
      relatedSymbols.push(node);
    } else if (node.type === 'FILE') {
      affectedModules.push(node);
    }
  }

  directDependents.sort((a, b) => a.node.id.localeCompare(b.node.id));
  transitiveDependents.sort((a, b) =>
    a.depth !== b.depth ? a.depth - b.depth : a.node.id.localeCompare(b.node.id)
  );
  relatedSymbols.sort((a, b) => a.id.localeCompare(b.id));
  affectedModules.sort((a, b) => a.id.localeCompare(b.id));

  return {
    targetNodeId,
    estimationDisclaimer: 'statically_estimated_not_runtime_guaranteed',
    directDependents,
    transitiveDependents,
    relatedSymbols,
    affectedModules,
    maxDepth,
  };
}

import type { ProjectGraphEdge, ProjectGraphNode } from '@aegus/contracts';
import type { DependencySummary } from '../models/graph-types.js';

const DEPENDENCY_EDGE_TYPES = new Set(['IMPORTS', 'RE_EXPORTS', 'DEPENDS_ON']);

export function analyzeNodeDependencies(
  nodeId: string,
  nodeById: ReadonlyMap<string, ProjectGraphNode>,
  outgoingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>,
  incomingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>
): DependencySummary | undefined {
  const node = nodeById.get(nodeId);
  if (!node) {
    return undefined;
  }

  const directDependencies: ProjectGraphNode[] = [];
  const externalPackages: ProjectGraphNode[] = [];
  const seenOut = new Set<string>();

  for (const edge of outgoingById.get(nodeId) ?? []) {
    if (!DEPENDENCY_EDGE_TYPES.has(edge.type)) {
      continue;
    }
    const target = nodeById.get(edge.targetNodeId);
    if (!target || seenOut.has(target.id)) {
      continue;
    }
    seenOut.add(target.id);
    directDependencies.push(target);
    if (target.type === 'PACKAGE') {
      externalPackages.push(target);
    }
  }

  const reverseDependencies: ProjectGraphNode[] = [];
  const seenIn = new Set<string>();

  for (const edge of incomingById.get(nodeId) ?? []) {
    if (!DEPENDENCY_EDGE_TYPES.has(edge.type)) {
      continue;
    }
    const source = nodeById.get(edge.sourceNodeId);
    if (!source || seenIn.has(source.id)) {
      continue;
    }
    seenIn.add(source.id);
    reverseDependencies.push(source);
  }

  directDependencies.sort((a, b) => a.id.localeCompare(b.id));
  reverseDependencies.sort((a, b) => a.id.localeCompare(b.id));
  externalPackages.sort((a, b) => a.id.localeCompare(b.id));

  return {
    fileNodeId: node.id,
    relativePath: node.relativePath,
    directDependencies,
    reverseDependencies,
    outgoingCount: directDependencies.length,
    incomingCount: reverseDependencies.length,
    externalPackages,
  };
}

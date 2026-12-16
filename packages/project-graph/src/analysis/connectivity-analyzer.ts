import type { ProjectGraphEdge, ProjectGraphNode } from '@aegus/contracts';
import type { ConnectivityReport } from '../models/graph-types.js';

const MODULE_EDGE_TYPES = new Set(['IMPORTS', 'RE_EXPORTS', 'DEPENDS_ON']);

/**
 * Analyzes connected components, genuinely isolated files vs. files outside AST analysis scope,
 * unreferenced internal symbols, and most-connected modules.
 */
export function analyzeGraphConnectivity(
  nodes: readonly ProjectGraphNode[],
  edges: readonly ProjectGraphEdge[],
  outgoingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>,
  incomingById: ReadonlyMap<string, readonly ProjectGraphEdge[]>
): ConnectivityReport {
  const fileNodes = new Map<string, ProjectGraphNode>();
  const symbolNodes = new Map<string, ProjectGraphNode>();

  for (const node of nodes) {
    if (node.type === 'FILE') {
      fileNodes.set(node.id, node);
    } else if (node.type === 'SYMBOL') {
      symbolNodes.set(node.id, node);
    }
  }

  // Undirected adjacency over FILE nodes using IMPORTS/RE_EXPORTS
  const undirected = new Map<string, Set<string>>();
  for (const id of fileNodes.keys()) {
    undirected.set(id, new Set());
  }

  for (const edge of edges) {
    if (
      (edge.type === 'IMPORTS' || edge.type === 'RE_EXPORTS') &&
      fileNodes.has(edge.sourceNodeId) &&
      fileNodes.has(edge.targetNodeId)
    ) {
      undirected.get(edge.sourceNodeId)?.add(edge.targetNodeId);
      undirected.get(edge.targetNodeId)?.add(edge.sourceNodeId);
    }
  }

  const visited = new Set<string>();
  const connectedComponents: string[][] = [];

  for (const startId of [...fileNodes.keys()].sort()) {
    if (visited.has(startId)) {
      continue;
    }
    const component: string[] = [];
    const queue = [startId];
    visited.add(startId);

    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === undefined) {
        break;
      }
      component.push(curr);
      for (const next of [...(undirected.get(curr) ?? [])].sort()) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    component.sort();
    connectedComponents.push(component);
  }

  const isolatedFileIds: string[] = [];
  const outsideAnalysisScopeFileIds: string[] = [];
  const fileDegrees: Array<{ nodeId: string; relativePath: string | null; totalDegree: number }> =
    [];

  for (const [id, node] of fileNodes.entries()) {
    const outModule = (outgoingById.get(id) ?? []).filter((e) => MODULE_EDGE_TYPES.has(e.type));
    const inModule = (incomingById.get(id) ?? []).filter((e) => MODULE_EDGE_TYPES.has(e.type));
    const totalDegree = outModule.length + inModule.length;

    fileDegrees.push({
      nodeId: id,
      relativePath: node.relativePath,
      totalDegree,
    });

    const astAnalyzed = node.metadata['astAnalyzed'] === true;
    if (!astAnalyzed) {
      outsideAnalysisScopeFileIds.push(id);
    } else if (totalDegree === 0) {
      isolatedFileIds.push(id);
    }
  }

  const unreferencedSymbolIds: string[] = [];
  for (const [id, node] of symbolNodes.entries()) {
    const exported = node.metadata['exported'] === true;
    const incomingCallsOrExports = (incomingById.get(id) ?? []).filter(
      (e) => e.type === 'CALLS' || e.type === 'EXPORTS'
    );
    if (!exported && incomingCallsOrExports.length === 0) {
      unreferencedSymbolIds.push(id);
    }
  }

  isolatedFileIds.sort();
  outsideAnalysisScopeFileIds.sort();
  unreferencedSymbolIds.sort();
  fileDegrees.sort((a, b) =>
    b.totalDegree !== a.totalDegree
      ? b.totalDegree - a.totalDegree
      : a.nodeId.localeCompare(b.nodeId)
  );

  return {
    connectedComponents,
    isolatedFileIds,
    outsideAnalysisScopeFileIds,
    unreferencedSymbolIds,
    mostConnectedFiles: fileDegrees.slice(0, 10),
  };
}

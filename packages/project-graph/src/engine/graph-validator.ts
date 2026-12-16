import {
  type GraphValidationWarning,
  type ProjectGraphEdge,
  ProjectGraphEdgeTypeSchema,
  type ProjectGraphNode,
  ProjectGraphNodeTypeSchema,
} from '@aegus/contracts';

const SELF_LOOP_ALLOWED_EDGES = new Set(['CALLS']);

export interface GraphValidationOutput {
  readonly validEdges: ProjectGraphEdge[];
  readonly warnings: GraphValidationWarning[];
}

/**
 * Validates graph structural integrity, node/edge references, types, evidence, and self-loops.
 * Never silently discards invalid relationships—records explicit warnings.
 */
export function validateProjectGraph(
  nodes: readonly ProjectGraphNode[],
  edges: readonly ProjectGraphEdge[]
): GraphValidationOutput {
  const warnings: GraphValidationWarning[] = [];
  const nodeMap = new Map<string, ProjectGraphNode>();

  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      warnings.push({
        code: 'DUPLICATE_NODE_ID',
        message: `Duplicate node ID detected: "${node.id}"`,
        nodeId: node.id,
        severity: 'warning',
      });
      continue;
    }

    if (!ProjectGraphNodeTypeSchema.safeParse(node.type).success) {
      warnings.push({
        code: 'INVALID_NODE_TYPE',
        message: `Invalid node type "${node.type}" on node "${node.id}"`,
        nodeId: node.id,
        severity: 'error',
      });
      continue;
    }

    if (node.evidence.length === 0) {
      warnings.push({
        code: 'INVALID_NODE_EVIDENCE',
        message: `Node "${node.id}" has no supporting evidence`,
        nodeId: node.id,
        severity: 'warning',
      });
    }

    nodeMap.set(node.id, node);
  }

  const validEdges: ProjectGraphEdge[] = [];
  const seenEdgeIds = new Set<string>();

  for (const edge of edges) {
    if (seenEdgeIds.has(edge.id)) {
      warnings.push({
        code: 'DUPLICATE_EDGE_ID',
        message: `Duplicate edge ID detected: "${edge.id}"`,
        edgeId: edge.id,
        severity: 'warning',
      });
      continue;
    }
    seenEdgeIds.add(edge.id);

    if (!ProjectGraphEdgeTypeSchema.safeParse(edge.type).success) {
      warnings.push({
        code: 'INVALID_EDGE_TYPE',
        message: `Invalid edge type "${edge.type}" on edge "${edge.id}"`,
        edgeId: edge.id,
        severity: 'error',
      });
      continue;
    }

    const source = nodeMap.get(edge.sourceNodeId);
    if (!source) {
      warnings.push({
        code: 'MISSING_SOURCE_NODE',
        message: `Edge "${edge.id}" references missing source node "${edge.sourceNodeId}"`,
        edgeId: edge.id,
        severity: 'error',
      });
      continue;
    }

    const target = nodeMap.get(edge.targetNodeId);
    if (!target) {
      warnings.push({
        code: 'MISSING_TARGET_NODE',
        message: `Edge "${edge.id}" references missing target node "${edge.targetNodeId}"`,
        edgeId: edge.id,
        severity: 'error',
      });
      continue;
    }

    if (source.workspaceId !== target.workspaceId) {
      warnings.push({
        code: 'CROSS_WORKSPACE_REFERENCE',
        message: `Edge "${edge.id}" crosses workspace boundaries (${source.workspaceId} -> ${target.workspaceId})`,
        edgeId: edge.id,
        severity: 'warning',
      });
    }

    if (edge.sourceNodeId === edge.targetNodeId && !SELF_LOOP_ALLOWED_EDGES.has(edge.type)) {
      warnings.push({
        code: 'DISALLOWED_SELF_REFERENCE',
        message: `Disallowed self-reference on edge "${edge.id}" of type "${edge.type}"`,
        edgeId: edge.id,
        severity: 'warning',
      });
      continue;
    }

    if (edge.evidence.length === 0) {
      warnings.push({
        code: 'INVALID_EDGE_EVIDENCE',
        message: `Edge "${edge.id}" has no supporting evidence`,
        edgeId: edge.id,
        severity: 'warning',
      });
    }

    if (edge.type === 'CALLS' && (source.type !== 'SYMBOL' || target.type !== 'SYMBOL')) {
      warnings.push({
        code: 'UNSUPPORTED_RELATIONSHIP',
        message: `CALLS edge "${edge.id}" must connect SYMBOL -> SYMBOL`,
        edgeId: edge.id,
        severity: 'warning',
      });
      continue;
    }

    validEdges.push(edge);
  }

  return { validEdges, warnings };
}

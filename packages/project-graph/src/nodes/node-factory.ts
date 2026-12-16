import type {
  GraphEvidenceRecord,
  ProjectGraphNode,
  ProjectGraphNodeType,
} from '@aegus/contracts';

export function createGraphNode(params: {
  readonly id: string;
  readonly type: ProjectGraphNodeType;
  readonly label: string;
  readonly workspaceId: string;
  readonly relativePath: string | null;
  readonly metadata?: Record<string, unknown>;
  readonly evidence: readonly GraphEvidenceRecord[];
  readonly createdAt: string;
}): ProjectGraphNode {
  return {
    id: params.id,
    type: params.type,
    label: params.label,
    workspaceId: params.workspaceId,
    relativePath: params.relativePath,
    metadata: params.metadata ?? {},
    evidence: [...params.evidence],
    createdAt: params.createdAt,
  };
}

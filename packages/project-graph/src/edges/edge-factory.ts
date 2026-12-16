import type {
  GraphEvidenceRecord,
  GraphSourceLocation,
  ProjectGraphEdge,
  ProjectGraphEdgeType,
} from '@aegus/contracts';
import { makeEdgeId } from '../utils/stable-id.js';

export function createGraphEdge(params: {
  readonly type: ProjectGraphEdgeType;
  readonly sourceNodeId: string;
  readonly targetNodeId: string;
  readonly evidence: readonly GraphEvidenceRecord[];
  readonly confidence: number;
  readonly sourceLocation?: GraphSourceLocation;
}): ProjectGraphEdge {
  return {
    id: makeEdgeId(params.type, params.sourceNodeId, params.targetNodeId),
    type: params.type,
    sourceNodeId: params.sourceNodeId,
    targetNodeId: params.targetNodeId,
    evidence: [...params.evidence],
    confidence: params.confidence,
    ...(params.sourceLocation !== undefined ? { sourceLocation: params.sourceLocation } : {}),
  };
}

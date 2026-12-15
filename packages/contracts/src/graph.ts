import { z } from 'zod';

/**
 * Supported node classifications in the Aegus Project Graph.
 */
export const GraphNodeTypeSchema = z.enum([
  'workspace',
  'package',
  'directory',
  'file',
  'symbol',
  'dependency',
  'entrypoint',
  'configuration',
]);
export type GraphNodeType = z.infer<typeof GraphNodeTypeSchema>;

/**
 * Supported relationship classifications between {@link GraphNode} entities.
 */
export const GraphEdgeTypeSchema = z.enum([
  'contains',
  'imports',
  'exports',
  'depends_on',
  'references',
  'entrypoint_of',
]);
export type GraphEdgeType = z.infer<typeof GraphEdgeTypeSchema>;

/**
 * Evidence source that produced a {@link GraphEdge}.
 */
export const EdgeProvenanceSchema = z.enum(['ast', 'manifest', 'filesystem', 'heuristic']);
export type EdgeProvenance = z.infer<typeof EdgeProvenanceSchema>;

/**
 * A structural node in the Aegus Project Graph.
 */
export const GraphNodeSchema = z.object({
  id: z.string().min(1),
  type: GraphNodeTypeSchema,
  name: z.string().min(1),
  path: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

/**
 * A directed relationship between two nodes in the Aegus Project Graph.
 */
export const GraphEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  type: GraphEdgeTypeSchema,
  provenance: EdgeProvenanceSchema,
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

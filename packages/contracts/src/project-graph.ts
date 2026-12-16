import { z } from 'zod';
import { ScanResultSchema } from './scanner.js';
import { SourceAnalysisResultSchema } from './source-analysis.js';
import { TechnologyDetectionResultSchema } from './technology.js';

export const ProjectGraphNodeTypeSchema = z.enum([
  'WORKSPACE',
  'DIRECTORY',
  'FILE',
  'SYMBOL',
  'PACKAGE',
  'CONFIGURATION',
]);
export type ProjectGraphNodeType = z.infer<typeof ProjectGraphNodeTypeSchema>;

export const ProjectGraphEdgeTypeSchema = z.enum([
  'CONTAINS',
  'IMPORTS',
  'EXPORTS',
  'RE_EXPORTS',
  'DEFINES',
  'CALLS',
  'DEPENDS_ON',
  'CONFIGURES',
]);
export type ProjectGraphEdgeType = z.infer<typeof ProjectGraphEdgeTypeSchema>;

export const GraphEvidenceRecordSchema = z.object({
  sourcePath: z.string().min(1),
  source: z.enum(['scanner', 'technology_detector', 'ast_analyzer']),
  description: z.string().min(1),
});
export type GraphEvidenceRecord = z.infer<typeof GraphEvidenceRecordSchema>;

export const ProjectGraphNodeSchema = z.object({
  id: z.string().min(1),
  type: ProjectGraphNodeTypeSchema,
  label: z.string().min(1),
  workspaceId: z.string().min(1),
  relativePath: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  evidence: z.array(GraphEvidenceRecordSchema).min(1),
  createdAt: z.string().datetime(),
});
export type ProjectGraphNode = z.infer<typeof ProjectGraphNodeSchema>;

export const GraphSourceLocationSchema = z.object({
  filePath: z.string().min(1),
  line: z.number().int().positive(),
});
export type GraphSourceLocation = z.infer<typeof GraphSourceLocationSchema>;

export const ProjectGraphEdgeSchema = z.object({
  id: z.string().min(1),
  type: ProjectGraphEdgeTypeSchema,
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  evidence: z.array(GraphEvidenceRecordSchema).min(1),
  confidence: z.number().min(0).max(1),
  sourceLocation: GraphSourceLocationSchema.optional(),
});
export type ProjectGraphEdge = z.infer<typeof ProjectGraphEdgeSchema>;

export const GraphValidationWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  nodeId: z.string().optional(),
  edgeId: z.string().optional(),
  severity: z.enum(['info', 'warning', 'error']),
});
export type GraphValidationWarning = z.infer<typeof GraphValidationWarningSchema>;

export const ProjectGraphStatisticsSchema = z.object({
  nodeCount: z.number().int().nonnegative(),
  edgeCount: z.number().int().nonnegative(),
  fileCount: z.number().int().nonnegative(),
  directoryCount: z.number().int().nonnegative(),
  symbolCount: z.number().int().nonnegative(),
  packageCount: z.number().int().nonnegative(),
  configurationCount: z.number().int().nonnegative(),
  cycleCount: z.number().int().nonnegative(),
  isolatedFileCount: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
});
export type ProjectGraphStatistics = z.infer<typeof ProjectGraphStatisticsSchema>;

export const ProjectGraphInputSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  scanResult: ScanResultSchema,
  technologyResult: TechnologyDetectionResultSchema.optional(),
  sourceAnalysisResult: SourceAnalysisResultSchema.optional(),
});
export type ProjectGraphInput = z.infer<typeof ProjectGraphInputSchema>;

export const ProjectGraphSchema = z.object({
  graphVersion: z.string().min(1),
  workspaceId: z.string().min(1),
  scanId: z.string().min(1),
  createdAt: z.string().datetime(),
  nodes: z.array(ProjectGraphNodeSchema),
  edges: z.array(ProjectGraphEdgeSchema),
  warnings: z.array(GraphValidationWarningSchema),
  statistics: ProjectGraphStatisticsSchema,
  status: z.enum(['completed', 'partial', 'failed', 'cancelled']),
});
export type ProjectGraph = z.infer<typeof ProjectGraphSchema>;

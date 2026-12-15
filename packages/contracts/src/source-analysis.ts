import { z } from 'zod';
import { ScanResultSchema } from './scanner.js';

export const SourceImportKindSchema = z.enum([
  'named',
  'default',
  'namespace',
  'side_effect',
  'dynamic',
  'commonjs',
]);
export type SourceImportKind = z.infer<typeof SourceImportKindSchema>;

export const ImportResolutionStatusSchema = z.enum([
  'resolved_local',
  'external_package',
  'builtin_module',
  'unresolved_local',
  'unknown',
]);
export type ImportResolutionStatus = z.infer<typeof ImportResolutionStatusSchema>;

export const SourceImportSchema = z.object({
  id: z.string().min(1),
  sourcePath: z.string().min(1),
  specifier: z.string().min(1),
  kind: SourceImportKindSchema,
  importedNames: z.array(z.string()),
  isTypeOnly: z.boolean(),
  line: z.number().int().positive(),
  resolutionStatus: ImportResolutionStatusSchema,
  resolvedPath: z.string().min(1).nullable(),
});
export type SourceImport = z.infer<typeof SourceImportSchema>;

export const SourceExportKindSchema = z.enum([
  'named',
  'default',
  'reexport',
  'namespace_reexport',
]);
export type SourceExportKind = z.infer<typeof SourceExportKindSchema>;

export const SourceExportSchema = z.object({
  id: z.string().min(1),
  sourcePath: z.string().min(1),
  name: z.string().min(1),
  kind: SourceExportKindSchema,
  localName: z.string().min(1).nullable(),
  reexportSpecifier: z.string().min(1).nullable(),
  isTypeOnly: z.boolean(),
  line: z.number().int().positive(),
});
export type SourceExport = z.infer<typeof SourceExportSchema>;

export const SourceSymbolKindSchema = z.enum([
  'function',
  'arrow_function',
  'class',
  'method',
  'constructor',
  'interface',
  'type_alias',
  'enum',
  'variable',
  'constant',
  'react_component',
  'react_hook',
]);
export type SourceSymbolKind = z.infer<typeof SourceSymbolKindSchema>;

export const SourceSymbolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: SourceSymbolKindSchema,
  filePath: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
  exported: z.boolean(),
  parentSymbolId: z.string().min(1).nullable(),
  modifiers: z.array(z.string().min(1)),
  signature: z.string().optional(),
  reactConfidence: z.number().min(0).max(1).optional(),
  reactEvidence: z.array(z.string().min(1)).optional(),
});
export type SourceSymbol = z.infer<typeof SourceSymbolSchema>;

export const CallResolutionStatusSchema = z.enum(['resolved', 'ambiguous', 'unresolved']);
export type CallResolutionStatus = z.infer<typeof CallResolutionStatusSchema>;

export const SourceCallSchema = z.object({
  id: z.string().min(1),
  callerSymbolId: z.string().min(1),
  calleeName: z.string().min(1),
  calleeSymbolId: z.string().min(1).nullable(),
  filePath: z.string().min(1),
  line: z.number().int().positive(),
  resolutionStatus: CallResolutionStatusSchema,
});
export type SourceCall = z.infer<typeof SourceCallSchema>;

export const SourceFileAnalysisSchema = z.object({
  filePath: z.string().min(1),
  language: z.enum(['javascript', 'typescript']),
  status: z.enum(['analyzed', 'skipped', 'unsupported', 'failed']),
  symbols: z.array(SourceSymbolSchema),
  imports: z.array(SourceImportSchema),
  exports: z.array(SourceExportSchema),
  calls: z.array(SourceCallSchema),
  jsxUsed: z.boolean(),
  hookCalls: z.array(z.string().min(1)),
  parseErrors: z.array(z.string().min(1)),
});
export type SourceFileAnalysis = z.infer<typeof SourceFileAnalysisSchema>;

export const SourceAnalysisWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  path: z.string(),
  severity: z.enum(['info', 'warning', 'error']),
});
export type SourceAnalysisWarning = z.infer<typeof SourceAnalysisWarningSchema>;

export const SourceAnalysisStatisticsSchema = z.object({
  filesConsidered: z.number().int().nonnegative(),
  filesAnalyzed: z.number().int().nonnegative(),
  filesSkipped: z.number().int().nonnegative(),
  filesUnsupported: z.number().int().nonnegative(),
  filesFailed: z.number().int().nonnegative(),
  totalSymbols: z.number().int().nonnegative(),
  totalImports: z.number().int().nonnegative(),
  totalExports: z.number().int().nonnegative(),
  totalCalls: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
});
export type SourceAnalysisStatistics = z.infer<typeof SourceAnalysisStatisticsSchema>;

export const SourceAnalysisInputSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  scanResult: ScanResultSchema,
  maxSourceFileBytes: z.number().int().positive().optional(),
  concurrency: z.number().int().positive().max(32).optional(),
});
export type SourceAnalysisInput = z.infer<typeof SourceAnalysisInputSchema>;

export const SourceAnalysisResultSchema = z.object({
  workspaceId: z.string().min(1),
  scanId: z.string().min(1),
  analyzedAt: z.string().datetime(),
  analyzedFiles: z.array(SourceFileAnalysisSchema),
  skippedFiles: z.array(z.string().min(1)),
  unsupportedFiles: z.array(z.string().min(1)),
  warnings: z.array(SourceAnalysisWarningSchema),
  statistics: SourceAnalysisStatisticsSchema,
  status: z.enum(['completed', 'partial', 'failed', 'cancelled']),
});
export type SourceAnalysisResult = z.infer<typeof SourceAnalysisResultSchema>;

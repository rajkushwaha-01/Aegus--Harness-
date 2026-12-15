import { z } from 'zod';

/**
 * Input configuration for a deterministic workspace scan.
 */
export const ScanInputSchema = z.object({
  workspaceRoots: z.array(z.string().min(1)).min(1),
  include: z.array(z.string().min(1)).optional(),
  exclude: z.array(z.string().min(1)).optional(),
  maxFiles: z.number().int().positive().optional(),
  maxDepth: z.number().int().nonnegative().optional(),
  maxFileSizeBytes: z.number().int().positive().optional(),
  concurrency: z.number().int().positive().max(64).optional(),
  forceFullScan: z.boolean().optional(),
});
export type ScanInput = z.infer<typeof ScanInputSchema>;

/**
 * Outcome status for an individual discovered file.
 */
export const ScannedFileStatusSchema = z.enum(['analyzed', 'skipped', 'failed']);
export type ScannedFileStatus = z.infer<typeof ScannedFileStatusSchema>;

/**
 * Structural file classification (filesystem-only, no language detection).
 */
export const ScannedFileTypeSchema = z.enum(['regular', 'empty', 'oversized', 'unreadable']);
export type ScannedFileType = z.infer<typeof ScannedFileTypeSchema>;

/**
 * Metadata and integrity hash for a single scanned file.
 */
export const ScannedFileSchema = z.object({
  relativePath: z.string().min(1),
  name: z.string().min(1),
  extension: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  modifiedAt: z.string().datetime(),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  fileType: ScannedFileTypeSchema,
  status: ScannedFileStatusSchema,
});
export type ScannedFile = z.infer<typeof ScannedFileSchema>;

/**
 * Metadata for a discovered directory within a workspace root.
 */
export const ScannedDirectorySchema = z.object({
  relativePath: z.string().min(1),
  name: z.string().min(1),
  depth: z.number().int().nonnegative(),
});
export type ScannedDirectory = z.infer<typeof ScannedDirectorySchema>;

/**
 * Severity level for a {@link ScanWarning}.
 */
export const ScanWarningSeveritySchema = z.enum(['info', 'warning', 'error']);
export type ScanWarningSeverity = z.infer<typeof ScanWarningSeveritySchema>;

/**
 * Non-fatal warning or exclusion notice produced during scanning.
 */
export const ScanWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  path: z.string(),
  severity: ScanWarningSeveritySchema,
});
export type ScanWarning = z.infer<typeof ScanWarningSchema>;

/**
 * Aggregate counters and timing for a workspace scan.
 */
export const ScanStatisticsSchema = z.object({
  filesDiscovered: z.number().int().nonnegative(),
  filesAnalyzed: z.number().int().nonnegative(),
  filesSkipped: z.number().int().nonnegative(),
  filesExcluded: z.number().int().nonnegative(),
  directoriesDiscovered: z.number().int().nonnegative(),
  bytesAnalyzed: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
});
export type ScanStatistics = z.infer<typeof ScanStatisticsSchema>;

/**
 * Terminal outcome status of a workspace scan.
 */
export const ScanResultStatusSchema = z.enum(['completed', 'partial', 'failed', 'cancelled']);
export type ScanResultStatus = z.infer<typeof ScanResultStatusSchema>;

/**
 * Complete validated output of a deterministic workspace scan.
 */
export const ScanResultSchema = z.object({
  scanId: z.string().min(1),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime(),
  workspaceRoots: z.array(z.string().min(1)),
  files: z.array(ScannedFileSchema),
  directories: z.array(ScannedDirectorySchema),
  statistics: ScanStatisticsSchema,
  warnings: z.array(ScanWarningSchema),
  status: ScanResultStatusSchema,
});
export type ScanResult = z.infer<typeof ScanResultSchema>;

/**
 * Live or completed status snapshot for an active or recent scan.
 */
export const ScanStatusSchema = z.object({
  scanId: z.string().min(1),
  state: z.enum(['running', 'completed', 'partial', 'failed', 'cancelled']),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),
  filesDiscovered: z.number().int().nonnegative(),
  filesAnalyzed: z.number().int().nonnegative(),
});
export type ScanStatus = z.infer<typeof ScanStatusSchema>;

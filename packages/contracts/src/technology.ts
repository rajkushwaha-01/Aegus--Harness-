import { z } from 'zod';
import { ScanResultSchema } from './scanner.js';

/**
 * Classification of evidence supporting a technology detection.
 */
export const EvidenceTypeSchema = z.enum([
  'file_extension',
  'manifest_dependency',
  'dev_dependency',
  'configuration_file',
  'lockfile',
  'source_pattern',
]);
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

/**
 * Category of detected technology.
 */
export const TechnologyCategorySchema = z.enum([
  'language',
  'framework',
  'library',
  'package_manager',
  'build_tool',
  'configuration',
]);
export type TechnologyCategory = z.infer<typeof TechnologyCategorySchema>;

/**
 * Deterministic method used to establish a technology detection.
 */
export const DetectionMethodSchema = z.enum([
  'deterministic_extension',
  'deterministic_manifest',
  'deterministic_lockfile',
  'deterministic_config',
  'deterministic_multi_signal',
]);
export type DetectionMethod = z.infer<typeof DetectionMethodSchema>;

/**
 * Individual evidence record citing an exact file and observed signal.
 */
export const DetectionEvidenceSchema = z.object({
  sourcePath: z.string().min(1),
  evidenceType: EvidenceTypeSchema,
  description: z.string().min(1),
  observedValue: z.string().min(1),
});
export type DetectionEvidence = z.infer<typeof DetectionEvidenceSchema>;

const TechnologyDetectionBaseSchema = z.object({
  technologyId: z.string().min(1),
  displayName: z.string().min(1),
  category: TechnologyCategorySchema,
  ecosystem: z.string().min(1),
  confidence: z.number().min(0).max(1),
  evidence: z.array(DetectionEvidenceSchema).min(1),
  detectionMethod: DetectionMethodSchema,
});

/**
 * Language classification distinguishing programming languages from markup, style, data, and docs.
 */
export const LanguageKindSchema = z.enum([
  'programming',
  'markup',
  'style',
  'data',
  'documentation',
]);
export type LanguageKind = z.infer<typeof LanguageKindSchema>;

export const LanguageEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('language'),
  languageKind: LanguageKindSchema,
  fileCount: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  isPrimary: z.boolean(),
});
export type LanguageEvidence = z.infer<typeof LanguageEvidenceSchema>;

export const FrameworkEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('framework'),
});
export type FrameworkEvidence = z.infer<typeof FrameworkEvidenceSchema>;

export const LibraryEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('library'),
  usageStatus: z.enum(['declared_only', 'verified_usage']),
});
export type LibraryEvidence = z.infer<typeof LibraryEvidenceSchema>;

export const PackageManagerEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('package_manager'),
  ambiguous: z.boolean(),
});
export type PackageManagerEvidence = z.infer<typeof PackageManagerEvidenceSchema>;

export const BuildToolEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('build_tool'),
});
export type BuildToolEvidence = z.infer<typeof BuildToolEvidenceSchema>;

export const ConfigurationEvidenceSchema = TechnologyDetectionBaseSchema.extend({
  category: z.literal('configuration'),
});
export type ConfigurationEvidence = z.infer<typeof ConfigurationEvidenceSchema>;

export const TechnologyDetectionWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  path: z.string(),
  severity: z.enum(['info', 'warning', 'error']),
});
export type TechnologyDetectionWarning = z.infer<typeof TechnologyDetectionWarningSchema>;

export const TechnologyDetectionInputSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  scanResult: ScanResultSchema,
  maxManifestBytes: z.number().int().positive().optional(),
});
export type TechnologyDetectionInput = z.infer<typeof TechnologyDetectionInputSchema>;

export const TechnologyDetectionResultSchema = z.object({
  workspaceId: z.string().min(1),
  scanId: z.string().min(1),
  detectedAt: z.string().datetime(),
  languages: z.array(LanguageEvidenceSchema),
  frameworks: z.array(FrameworkEvidenceSchema),
  libraries: z.array(LibraryEvidenceSchema),
  packageManagers: z.array(PackageManagerEvidenceSchema),
  buildTools: z.array(BuildToolEvidenceSchema),
  configurations: z.array(ConfigurationEvidenceSchema),
  warnings: z.array(TechnologyDetectionWarningSchema),
  status: z.enum(['completed', 'partial', 'failed']),
});
export type TechnologyDetectionResult = z.infer<typeof TechnologyDetectionResultSchema>;

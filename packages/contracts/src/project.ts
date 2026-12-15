import { z } from 'zod';

/**
 * Status of a {@link ProjectSnapshot} lifecycle.
 */
export const SnapshotStatusSchema = z.enum(['pending', 'scanning', 'completed', 'failed']);
export type SnapshotStatus = z.infer<typeof SnapshotStatusSchema>;

/**
 * Schema and type representing a workspace project tracked by Aegus.
 */
export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rootUri: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  latestSnapshotId: z.string().min(1).nullable(),
  schemaVersion: z.string().min(1),
});
export type Project = z.infer<typeof ProjectSchema>;

/**
 * Schema and type representing a point-in-time deterministic scan of a {@link Project}.
 */
export const ProjectSnapshotSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  createdAt: z.string().datetime(),
  scannerVersion: z.string().min(1),
  rootHash: z.string().min(1),
  graphVersion: z.string().min(1),
  status: SnapshotStatusSchema,
});
export type ProjectSnapshot = z.infer<typeof ProjectSnapshotSchema>;

import { z } from 'zod';
import { ApplicationErrorSchema } from './errors.js';

/**
 * All event names supported by the Aegus typed event bus.
 */
export const AegusEventNameSchema = z.enum([
  'aegus.initialized',
  'aegus.disposed',
  'project.opened',
  'scan.started',
  'scan.completed',
  'scan.failed',
  'file.changed',
]);
export type AegusEventName = z.infer<typeof AegusEventNameSchema>;

export const AegusInitializedPayloadSchema = z.object({
  timestamp: z.string().datetime(),
});
export type AegusInitializedPayload = z.infer<typeof AegusInitializedPayloadSchema>;

export const AegusDisposedPayloadSchema = z.object({
  timestamp: z.string().datetime(),
});
export type AegusDisposedPayload = z.infer<typeof AegusDisposedPayloadSchema>;

export const ProjectOpenedPayloadSchema = z.object({
  projectId: z.string().min(1),
  rootUri: z.string().min(1),
  timestamp: z.string().datetime(),
});
export type ProjectOpenedPayload = z.infer<typeof ProjectOpenedPayloadSchema>;

export const ScanStartedPayloadSchema = z.object({
  projectId: z.string().min(1),
  snapshotId: z.string().min(1),
  timestamp: z.string().datetime(),
});
export type ScanStartedPayload = z.infer<typeof ScanStartedPayloadSchema>;

export const ScanCompletedPayloadSchema = z.object({
  projectId: z.string().min(1),
  snapshotId: z.string().min(1),
  nodeCount: z.number().int().nonnegative(),
  edgeCount: z.number().int().nonnegative(),
  timestamp: z.string().datetime(),
});
export type ScanCompletedPayload = z.infer<typeof ScanCompletedPayloadSchema>;

export const ScanFailedPayloadSchema = z.object({
  projectId: z.string().min(1),
  snapshotId: z.string().min(1),
  error: ApplicationErrorSchema,
  timestamp: z.string().datetime(),
});
export type ScanFailedPayload = z.infer<typeof ScanFailedPayloadSchema>;

export const FileChangedPayloadSchema = z.object({
  projectId: z.string().min(1),
  path: z.string().min(1),
  changeType: z.enum(['created', 'modified', 'deleted']),
  timestamp: z.string().datetime(),
});
export type FileChangedPayload = z.infer<typeof FileChangedPayloadSchema>;

/**
 * Mapping from event name to its typed payload.
 */
export interface AegusEventMap {
  'aegus.initialized': AegusInitializedPayload;
  'aegus.disposed': AegusDisposedPayload;
  'project.opened': ProjectOpenedPayload;
  'scan.started': ScanStartedPayload;
  'scan.completed': ScanCompletedPayload;
  'scan.failed': ScanFailedPayload;
  'file.changed': FileChangedPayload;
}

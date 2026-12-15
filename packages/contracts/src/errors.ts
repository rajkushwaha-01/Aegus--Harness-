import { z } from 'zod';

/**
 * Structured error contract used across Aegus packages.
 */
export const ApplicationErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
  recoverable: z.boolean(),
});
export type ApplicationError = z.infer<typeof ApplicationErrorSchema>;

import type { ApplicationError } from '@aegus/contracts';

/**
 * Structured error thrown by workspace discovery or scan coordination.
 */
export class ScannerError extends Error {
  public readonly applicationError: ApplicationError;

  public constructor(applicationError: ApplicationError) {
    super(applicationError.message);
    this.name = 'ScannerError';
    this.applicationError = applicationError;
  }
}

/**
 * Extracts a safe human-readable error message from an unknown thrown value.
 */
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Extracts a Node.js errno code if present on an unknown error.
 */
export function getErrnoCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === 'string') {
      return code;
    }
  }
  return undefined;
}

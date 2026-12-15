import type { ScannedFile } from '@aegus/contracts';

/**
 * Matches a file against an exact basename (case-insensitive for common configs or exact).
 */
export function matchesExactFileName(file: ScannedFile, targetName: string): boolean {
  return file.name === targetName;
}

/**
 * Matches a file's normalized relative path or basename against a list of regex patterns.
 */
export function matchesAnyPattern(file: ScannedFile, patterns: readonly RegExp[]): boolean {
  return patterns.some(
    (pattern) => pattern.test(file.relativePath) || pattern.test(file.name)
  );
}

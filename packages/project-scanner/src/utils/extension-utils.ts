import path from 'node:path';

/**
 * Extracts a normalized lowercase file extension (including the leading dot),
 * or an empty string for extensionless files and single-segment dotfiles.
 */
export function extractExtension(fileName: string): string {
  const ext = path.extname(fileName);
  return ext.toLowerCase();
}

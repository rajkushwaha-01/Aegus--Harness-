import path from 'node:path';

/**
 * Converts platform-specific path separators to POSIX forward slashes.
 */
export function normalizeToPosix(inputPath: string): string {
  return inputPath.replace(/\\/g, '/');
}

/**
 * Computes a normalized POSIX relative path from `rootPath` to `targetPath`.
 */
export function toRelativePosixPath(rootPath: string, targetPath: string): string {
  const rel = path.relative(rootPath, targetPath);
  const posix = normalizeToPosix(rel);
  return posix === '' ? '.' : posix;
}

/**
 * Verifies that `candidatePath` resides inside `rootPath` without escaping via `..` or absolute paths.
 */
export function isPathInsideRoot(rootPath: string, candidatePath: string): boolean {
  const rel = path.relative(rootPath, candidatePath);
  if (rel === '') {
    return true;
  }
  return (
    rel !== '..' &&
    !rel.startsWith('../') &&
    !rel.startsWith('..\\') &&
    !path.isAbsolute(rel)
  );
}

/**
 * Prefixes relative paths with a workspace root label when scanning multiple roots.
 */
export function formatScopedRelativePath(
  rootLabel: string,
  relativePath: string,
  isMultiRoot: boolean
): string {
  if (!isMultiRoot) {
    return relativePath;
  }
  if (relativePath === '.') {
    return rootLabel;
  }
  return `${rootLabel}/${relativePath}`;
}

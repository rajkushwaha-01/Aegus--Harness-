import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ValidatedWorkspaceRoot } from '../types/internal-types.js';
import { getErrnoCode, ScannerError, toErrorMessage } from '../utils/error-utils.js';

/**
 * Resolves, validates, and deduplicates workspace root paths for scanning.
 */
export async function discoverWorkspaceRoots(
  roots: readonly string[]
): Promise<ValidatedWorkspaceRoot[]> {
  if (roots.length === 0) {
    throw new ScannerError({
      code: 'INVALID_WORKSPACE_ROOTS',
      message: 'At least one workspace root must be provided',
      recoverable: false,
    });
  }

  const seenRealPaths = new Set<string>();
  const prelim: Array<{
    originalInput: string;
    resolvedPath: string;
    realPath: string;
    baseName: string;
  }> = [];

  for (const rawRoot of roots) {
    const trimmed = rawRoot.trim();
    if (trimmed === '') {
      throw new ScannerError({
        code: 'INVALID_WORKSPACE_ROOT',
        message: 'Workspace root path cannot be empty',
        details: { root: rawRoot },
        recoverable: false,
      });
    }

    const resolvedPath = path.resolve(trimmed);

    let stat;
    try {
      stat = await fs.stat(resolvedPath);
    } catch (error: unknown) {
      const code = getErrnoCode(error);
      if (code === 'ENOENT') {
        throw new ScannerError({
          code: 'WORKSPACE_ROOT_NOT_FOUND',
          message: `Workspace root does not exist: ${resolvedPath}`,
          details: { root: resolvedPath },
          recoverable: false,
        });
      }
      throw new ScannerError({
        code: 'WORKSPACE_ROOT_UNREADABLE',
        message: `Cannot access workspace root "${resolvedPath}": ${toErrorMessage(error)}`,
        details: { root: resolvedPath, errno: code },
        recoverable: false,
      });
    }

    if (!stat.isDirectory()) {
      throw new ScannerError({
        code: 'WORKSPACE_ROOT_NOT_DIRECTORY',
        message: `Workspace root is not a directory: ${resolvedPath}`,
        details: { root: resolvedPath },
        recoverable: false,
      });
    }

    try {
      await fs.access(resolvedPath, constants.R_OK);
    } catch (error: unknown) {
      throw new ScannerError({
        code: 'WORKSPACE_ROOT_UNREADABLE',
        message: `Workspace root is not readable: ${resolvedPath}`,
        details: { root: resolvedPath, reason: toErrorMessage(error) },
        recoverable: false,
      });
    }

    const realPath = await fs.realpath(resolvedPath);
    if (seenRealPaths.has(realPath)) {
      continue;
    }
    seenRealPaths.add(realPath);

    prelim.push({
      originalInput: rawRoot,
      resolvedPath,
      realPath,
      baseName: path.basename(resolvedPath) || 'root',
    });
  }

  const nameCounts = new Map<string, number>();
  return prelim.map((entry) => {
    const count = (nameCounts.get(entry.baseName) ?? 0) + 1;
    nameCounts.set(entry.baseName, count);
    const label = count === 1 ? entry.baseName : `${entry.baseName}-${String(count)}`;
    return {
      originalInput: entry.originalInput,
      resolvedPath: entry.resolvedPath,
      realPath: entry.realPath,
      label,
    };
  });
}

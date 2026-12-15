import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ScanWarning } from '@aegus/contracts';
import {
  type GitignoreScope,
  IgnoreEngine,
  parseGitignoreContent,
} from '../filtering/ignore-engine.js';
import type { SafetyFilter } from '../filtering/safety-filter.js';
import type {
  DiscoveredDirectoryEntry,
  DiscoveredFileCandidate,
  ValidatedWorkspaceRoot,
  WalkResult,
} from '../types/internal-types.js';
import { getErrnoCode, toErrorMessage } from '../utils/error-utils.js';
import {
  formatScopedRelativePath,
  isPathInsideRoot,
  toRelativePosixPath,
} from '../utils/path-utils.js';

export interface WalkOptions {
  readonly root: ValidatedWorkspaceRoot;
  readonly isMultiRoot: boolean;
  readonly ignoreEngine: IgnoreEngine;
  readonly safetyFilter: SafetyFilter;
  readonly maxDepth: number;
  readonly maxFiles: number;
  readonly remainingFileBudget: () => number;
  readonly signal: AbortSignal;
  readonly onDirectoryVisited?: (scopedPath: string) => void;
}

async function readGitignoreScope(
  dirPath: string,
  baseDir: string,
  warnings: ScanWarning[]
): Promise<GitignoreScope | null> {
  const gitignorePath = path.join(dirPath, '.gitignore');
  try {
    const content = await fs.readFile(gitignorePath, 'utf8');
    const rules = parseGitignoreContent(content);
    if (rules.length === 0) {
      return null;
    }
    return { baseDir, rules };
  } catch (error: unknown) {
    const code = getErrnoCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return null;
    }
    const displayPath = baseDir === '' ? '.gitignore' : `${baseDir}/.gitignore`;
    warnings.push({
      code: 'GITIGNORE_UNREADABLE',
      message: `Could not read "${displayPath}": ${toErrorMessage(error)}`,
      path: displayPath,
      severity: 'warning',
    });
    return null;
  }
}

/**
 * Recursively and asynchronously walks a validated workspace root without following symlinks.
 */
export async function walkWorkspaceRoot(options: WalkOptions): Promise<WalkResult> {
  const files: DiscoveredFileCandidate[] = [];
  const directories: DiscoveredDirectoryEntry[] = [];
  const warnings: ScanWarning[] = [];
  const visitedRealPaths = new Set<string>([options.root.realPath]);
  let filesExcluded = 0;
  let limitReached = false;

  async function walkDir(
    dirPath: string,
    depth: number,
    parentScopes: readonly GitignoreScope[]
  ): Promise<void> {
    if (options.signal.aborted) {
      return;
    }

    if (files.length >= options.remainingFileBudget()) {
      limitReached = true;
      return;
    }

    let entries: Dirent[];
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch (error: unknown) {
      const rel = toRelativePosixPath(options.root.resolvedPath, dirPath);
      const scoped = formatScopedRelativePath(options.root.label, rel, options.isMultiRoot);
      warnings.push({
        code: 'DIRECTORY_UNREADABLE',
        message: `Skipping unreadable directory "${scoped}": ${toErrorMessage(error)}`,
        path: scoped,
        severity: 'warning',
      });
      return;
    }

    // Deterministic entry order before traversal
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    const currentRel = toRelativePosixPath(options.root.resolvedPath, dirPath);
    const gitignoreBase = currentRel === '.' ? '' : currentRel;
    const localScope = await readGitignoreScope(dirPath, gitignoreBase, warnings);
    const scopes = localScope ? [...parentScopes, localScope] : parentScopes;

    for (const entry of entries) {
      if (files.length >= options.remainingFileBudget()) {
        limitReached = true;
        return;
      }

      const fullPath = path.join(dirPath, entry.name);
      if (!isPathInsideRoot(options.root.resolvedPath, fullPath)) {
        continue;
      }

      const rootRelativePath = toRelativePosixPath(options.root.resolvedPath, fullPath);
      const scopedRelativePath = formatScopedRelativePath(
        options.root.label,
        rootRelativePath,
        options.isMultiRoot
      );

      if (entry.isSymbolicLink()) {
        filesExcluded += 1;
        warnings.push({
          code: 'SYMLINK_SKIPPED',
          message: `Skipped symbolic link "${scopedRelativePath}" (symlinks are not followed by default)`,
          path: scopedRelativePath,
          severity: 'info',
        });
        continue;
      }

      const isDirectory = entry.isDirectory();
      const ignoreDecision = options.ignoreEngine.evaluate(
        rootRelativePath,
        entry.name,
        isDirectory,
        scopes
      );

      if (ignoreDecision.ignored) {
        if (!isDirectory) {
          filesExcluded += 1;
        }
        continue;
      }

      if (isDirectory) {
        if (depth >= options.maxDepth) {
          warnings.push({
            code: 'MAX_DEPTH_REACHED',
            message: `Skipped directory "${scopedRelativePath}" because maxDepth (${String(options.maxDepth)}) was reached`,
            path: scopedRelativePath,
            severity: 'info',
          });
          continue;
        }

        try {
          const realDir = await fs.realpath(fullPath);
          if (visitedRealPaths.has(realDir)) {
            continue;
          }
          visitedRealPaths.add(realDir);
        } catch (error: unknown) {
          warnings.push({
            code: 'DIRECTORY_UNREADABLE',
            message: `Could not resolve directory "${scopedRelativePath}": ${toErrorMessage(error)}`,
            path: scopedRelativePath,
            severity: 'warning',
          });
          continue;
        }

        directories.push({
          rootRelativePath,
          scopedRelativePath,
          name: entry.name,
          depth: depth + 1,
        });
        options.onDirectoryVisited?.(scopedRelativePath);

        await walkDir(fullPath, depth + 1, scopes);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const safetyDecision = options.safetyFilter.evaluate(rootRelativePath, entry.name);
      if (safetyDecision.excluded) {
        filesExcluded += 1;
        warnings.push({
          code: 'SENSITIVE_FILE_EXCLUDED',
          message: `Excluded sensitive file "${scopedRelativePath}" (matched rule: ${safetyDecision.matchedPattern ?? 'safety'})`,
          path: scopedRelativePath,
          severity: 'info',
        });
        continue;
      }

      files.push({
        absolutePath: fullPath,
        rootRelativePath,
        scopedRelativePath,
        name: entry.name,
        depth: depth + 1,
      });
    }
  }

  await walkDir(options.root.resolvedPath, 0, []);

  return {
    files,
    directories,
    warnings,
    filesExcluded,
    limitReached,
  };
}

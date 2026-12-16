import fs from 'node:fs/promises';
import path from 'node:path';
import type { ScannedFile, TechnologyDetectionWarning } from '@aegus/contracts';

export const DEFAULT_MAX_MANIFEST_BYTES = 512 * 1024;

function isInsideRoot(rootPath: string, candidatePath: string): boolean {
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
 * Resolves an eligible {@link ScannedFile} against the scan's workspace roots safely,
 * caching file contents per detection run and enforcing size limits.
 */
export class SafeFileReader {
  private readonly workspaceRoots: readonly string[];
  private readonly maxBytes: number;
  private readonly cache = new Map<string, string | null>();
  private readonly cacheReads: boolean;
  private readonly warnings: TechnologyDetectionWarning[];
  private readonly isMultiRoot: boolean;
  private readonly rootLabels: ReadonlyMap<string, string>;

  public constructor(options: {
    readonly workspaceRoots: readonly string[];
    readonly maxBytes?: number;
    readonly cacheReads?: boolean;
    readonly warnings: TechnologyDetectionWarning[];
  }) {
    this.workspaceRoots = options.workspaceRoots.map((r) => path.resolve(r));
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_MANIFEST_BYTES;
    this.cacheReads = options.cacheReads ?? true;
    this.warnings = options.warnings;
    this.isMultiRoot = this.workspaceRoots.length > 1;

    const labels = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const root of this.workspaceRoots) {
      const base = path.basename(root) || 'root';
      const count = (counts.get(base) ?? 0) + 1;
      counts.set(base, count);
      const label = count === 1 ? base : `${base}-${String(count)}`;
      labels.set(label, root);
    }
    this.rootLabels = labels;
  }

  public async readText(file: ScannedFile): Promise<string | null> {
    if (file.status !== 'analyzed') {
      return null;
    }

    const cached = this.cache.get(file.relativePath);
    if (cached !== undefined) {
      return cached;
    }

    if (file.sizeBytes > this.maxBytes) {
      this.warnings.push({
        code: 'MANIFEST_TOO_LARGE',
        message: `Skipped reading "${file.relativePath}" (${String(file.sizeBytes)} bytes exceeds manifest limit of ${String(this.maxBytes)} bytes)`,
        path: file.relativePath,
        severity: 'warning',
      });
      this.cache.set(file.relativePath, null);
      return null;
    }

    const resolved = this.resolveFilePath(file.relativePath);
    if (resolved === null) {
      this.warnings.push({
        code: 'MANIFEST_OUTSIDE_WORKSPACE',
        message: `Rejected path "${file.relativePath}" outside configured workspace roots`,
        path: file.relativePath,
        severity: 'warning',
      });
      this.cache.set(file.relativePath, null);
      return null;
    }

    try {
      const content = await fs.readFile(resolved, 'utf8');
      if (this.cacheReads) {
        this.cache.set(file.relativePath, content);
      }
      return content;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.warnings.push({
        code: 'MANIFEST_READ_FAILED',
        message: `Failed to read "${file.relativePath}": ${message}`,
        path: file.relativePath,
        severity: 'warning',
      });
      this.cache.set(file.relativePath, null);
      return null;
    }
  }

  private resolveFilePath(relativePath: string): string | null {
    if (!this.isMultiRoot) {
      const root = this.workspaceRoots[0];
      if (!root) {
        return null;
      }
      const candidate = path.resolve(root, relativePath);
      return isInsideRoot(root, candidate) ? candidate : null;
    }

    const slashIndex = relativePath.indexOf('/');
    if (slashIndex <= 0) {
      return null;
    }
    const label = relativePath.slice(0, slashIndex);
    const subPath = relativePath.slice(slashIndex + 1);
    const root = this.rootLabels.get(label);
    if (!root) {
      return null;
    }
    const candidate = path.resolve(root, subPath);
    return isInsideRoot(root, candidate) ? candidate : null;
  }
}

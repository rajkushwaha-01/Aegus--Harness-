import { createHash } from 'node:crypto';
import path from 'node:path';
import type { ProjectGraphEdgeType } from '@aegus/contracts';

/**
 * Generates a portable workspace identifier without embedding machine-specific absolute paths.
 */
export function createPortableWorkspaceId(rootLabels: readonly string[]): string {
  const digest = createHash('sha256')
    .update([...rootLabels].sort().join('|'))
    .digest('hex')
    .slice(0, 12);
  return `ws:${digest}`;
}

export function computeRootLabels(workspaceRoots: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return workspaceRoots.map((root) => {
    const base = path.basename(path.resolve(root)) || 'root';
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    return count === 1 ? base : `${base}-${String(count)}`;
  });
}

export function makeWorkspaceNodeId(rootLabel: string): string {
  return `workspace:${rootLabel}`;
}

export function makeDirectoryNodeId(relativePath: string): string {
  return `dir:${relativePath}`;
}

export function makeFileNodeId(relativePath: string): string {
  return `file:${relativePath}`;
}

export function makeSymbolNodeId(symbolId: string): string {
  return `sym:${symbolId}`;
}

export function makePackageNodeId(ecosystem: string, packageName: string): string {
  return `pkg:${ecosystem}:${packageName}`;
}

export function makeConfigNodeId(technologyId: string, relativePath: string): string {
  return `cfg:${technologyId}:${relativePath}`;
}

export function makeEdgeId(
  type: ProjectGraphEdgeType,
  sourceNodeId: string,
  targetNodeId: string
): string {
  return `edge:${type}:${sourceNodeId}->${targetNodeId}`;
}

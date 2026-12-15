import type { ScannedFile, TechnologyDetectionWarning } from '@aegus/contracts';
import type { ParsedPackageJson } from '../types/internal-types.js';

function toDependencyMap(raw: unknown): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return map;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') {
      map.set(key, value);
    }
  }
  return map;
}

/**
 * Safely parses `package.json` files without executing scripts or throwing on malformed JSON.
 */
export async function readPackageJsonManifests(
  files: readonly ScannedFile[],
  readText: (file: ScannedFile) => Promise<string | null>,
  warnings: TechnologyDetectionWarning[]
): Promise<ParsedPackageJson[]> {
  const results: ParsedPackageJson[] = [];

  for (const file of files) {
    if (file.name !== 'package.json' || file.status !== 'analyzed') {
      continue;
    }

    const content = await readText(file);
    if (content === null) {
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      warnings.push({
        code: 'MALFORMED_MANIFEST',
        message: `Malformed JSON in "${file.relativePath}": ${message}`,
        path: file.relativePath,
        severity: 'warning',
      });
      continue;
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      warnings.push({
        code: 'INVALID_MANIFEST_STRUCTURE',
        message: `Expected JSON object in "${file.relativePath}"`,
        path: file.relativePath,
        severity: 'warning',
      });
      continue;
    }

    const record = parsed as Record<string, unknown>;
    const name = typeof record['name'] === 'string' ? record['name'] : undefined;
    const packageManagerField =
      typeof record['packageManager'] === 'string' ? record['packageManager'] : undefined;

    results.push({
      filePath: file.relativePath,
      ...(name !== undefined ? { name } : {}),
      ...(packageManagerField !== undefined ? { packageManagerField } : {}),
      dependencies: toDependencyMap(record['dependencies']),
      devDependencies: toDependencyMap(record['devDependencies']),
      peerDependencies: toDependencyMap(record['peerDependencies']),
    });
  }

  return results;
}

import { builtinModules } from 'node:module';
import path from 'node:path';
import type { ImportResolutionStatus, ScannedFile } from '@aegus/contracts';
import ts from 'typescript';

const BUILTIN_SET = new Set<string>([
  ...builtinModules,
  ...builtinModules.map((m) => (m.startsWith('node:') ? m : `node:${m}`)),
]);

const RESOLUTION_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
];

const ESM_TO_TS_MAP: Readonly<Record<string, readonly string[]>> = {
  '.js': ['.ts', '.tsx', '.js', '.jsx'],
  '.mjs': ['.mts', '.mjs'],
  '.cjs': ['.cts', '.cjs'],
};

export interface TsPathConfig {
  readonly baseDir: string;
  readonly baseUrl: string;
  readonly paths: Readonly<Record<string, readonly string[]>>;
}

export interface ImportResolution {
  readonly resolutionStatus: ImportResolutionStatus;
  readonly resolvedPath: string | null;
}

function normalizePosix(p: string): string {
  return p.replace(/\\/g, '/');
}

/**
 * Parses `tsconfig.json` compilerOptions (`baseUrl`, `paths`) safely without executing code.
 */
export function parseTsConfigPaths(
  tsconfigPath: string,
  content: string
): TsPathConfig | null {
  const parsed = ts.parseConfigFileTextToJson(tsconfigPath, content);
  if (parsed.error || typeof parsed.config !== 'object' || parsed.config === null) {
    return null;
  }

  const config = parsed.config as Record<string, unknown>;
  const compilerOptions = config['compilerOptions'];
  if (typeof compilerOptions !== 'object' || compilerOptions === null) {
    return null;
  }

  const opts = compilerOptions as Record<string, unknown>;
  const rawBaseUrl = typeof opts['baseUrl'] === 'string' ? opts['baseUrl'] : '.';
  const rawPaths = opts['paths'];
  const paths: Record<string, readonly string[]> = {};

  if (typeof rawPaths === 'object' && rawPaths !== null && !Array.isArray(rawPaths)) {
    for (const [alias, targets] of Object.entries(rawPaths)) {
      if (Array.isArray(targets)) {
        const validTargets = targets.filter((t): t is string => typeof t === 'string');
        if (validTargets.length > 0) {
          paths[alias] = validTargets;
        }
      }
    }
  }

  if (Object.keys(paths).length === 0 && typeof opts['baseUrl'] !== 'string') {
    return null;
  }

  const dir = path.posix.dirname(normalizePosix(tsconfigPath));
  const baseDir = dir === '.' ? '' : dir;
  const baseUrl = normalizePosix(path.posix.join(baseDir, normalizePosix(rawBaseUrl)));

  return {
    baseDir,
    baseUrl: baseUrl === '.' ? '' : baseUrl,
    paths,
  };
}

/**
 * Conservatively resolves local relative imports and tsconfig path aliases against known scanned files.
 */
export class ImportResolver {
  private readonly knownFiles: ReadonlySet<string>;
  private readonly tsConfigs: readonly TsPathConfig[];

  public constructor(files: readonly ScannedFile[], tsConfigs: readonly TsPathConfig[] = []) {
    this.knownFiles = new Set(
      files.filter((f) => f.status === 'analyzed').map((f) => normalizePosix(f.relativePath))
    );
    this.tsConfigs = tsConfigs;
  }

  public resolve(fromFilePath: string, specifier: string): ImportResolution {
    const trimmed = specifier.trim();
    if (trimmed === '') {
      return { resolutionStatus: 'unknown', resolvedPath: null };
    }

    if (BUILTIN_SET.has(trimmed)) {
      return { resolutionStatus: 'builtin_module', resolvedPath: null };
    }

    if (trimmed.startsWith('./') || trimmed.startsWith('../') || trimmed === '.' || trimmed === '..') {
      const fromDir = path.posix.dirname(normalizePosix(fromFilePath));
      const joined = normalizePosix(path.posix.normalize(path.posix.join(fromDir, trimmed)));
      const found = this.probeCandidate(joined);
      return found !== null
        ? { resolutionStatus: 'resolved_local', resolvedPath: found }
        : { resolutionStatus: 'unresolved_local', resolvedPath: null };
    }

    // Try tsconfig path aliases
    for (const cfg of this.tsConfigs) {
      for (const [pattern, targets] of Object.entries(cfg.paths)) {
        const matched = this.matchAlias(pattern, trimmed);
        if (matched === null) {
          continue;
        }
        for (const target of targets) {
          const substituted = target.replace('*', matched);
          const candidate = normalizePosix(
            path.posix.normalize(path.posix.join(cfg.baseUrl, substituted))
          );
          const found = this.probeCandidate(candidate);
          if (found !== null) {
            return { resolutionStatus: 'resolved_local', resolvedPath: found };
          }
        }
      }
    }

    return { resolutionStatus: 'external_package', resolvedPath: null };
  }

  private matchAlias(pattern: string, specifier: string): string | null {
    const starIndex = pattern.indexOf('*');
    if (starIndex === -1) {
      return pattern === specifier ? '' : null;
    }
    const prefix = pattern.slice(0, starIndex);
    const suffix = pattern.slice(starIndex + 1);
    if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) {
      return null;
    }
    return specifier.slice(prefix.length, specifier.length - suffix.length);
  }

  private probeCandidate(candidate: string): string | null {
    if (this.knownFiles.has(candidate)) {
      return candidate;
    }

    // Handle ESM TS import convention (e.g. ./foo.js -> ./foo.ts)
    const ext = path.posix.extname(candidate).toLowerCase();
    const mappedExts = ESM_TO_TS_MAP[ext];
    if (mappedExts) {
      const stem = candidate.slice(0, -ext.length);
      for (const candidateExt of mappedExts) {
        const mapped = `${stem}${candidateExt}`;
        if (this.knownFiles.has(mapped)) {
          return mapped;
        }
      }
    }

    for (const tryExt of RESOLUTION_EXTENSIONS) {
      const withExt = `${candidate}${tryExt}`;
      if (this.knownFiles.has(withExt)) {
        return withExt;
      }
    }

    for (const tryExt of RESOLUTION_EXTENSIONS) {
      const indexFile = path.posix.join(candidate, `index${tryExt}`);
      if (this.knownFiles.has(indexFile)) {
        return indexFile;
      }
    }

    return null;
  }
}

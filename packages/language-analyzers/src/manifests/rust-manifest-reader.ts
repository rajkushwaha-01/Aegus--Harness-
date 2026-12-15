import type { ScannedFile, TechnologyDetectionWarning } from '@aegus/contracts';
import type { ParsedDependencyManifest } from '../types/internal-types.js';

function parseCargoToml(content: string): Set<string> {
  const deps = new Set<string>();
  let inDeps = false;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (line === '') {
      continue;
    }
    if (line.startsWith('[')) {
      inDeps =
        line === '[dependencies]' ||
        line === '[dev-dependencies]' ||
        line === '[build-dependencies]';
      continue;
    }
    if (!inDeps) {
      continue;
    }
    const match = /^([A-Za-z0-9_-]+)\s*=/.exec(line);
    if (match?.[1]) {
      deps.add(match[1].toLowerCase());
    }
  }
  return deps;
}

function parseGoMod(content: string): Set<string> {
  const deps = new Set<string>();
  const requirePattern = /^\s*(?:require\s+)?([A-Za-z0-9.-]+\/[A-Za-z0-9./_-]+)\s+v/gm;
  let match: RegExpExecArray | null;
  while ((match = requirePattern.exec(content)) !== null) {
    if (match[1]) {
      deps.add(match[1].toLowerCase());
    }
  }
  return deps;
}

function parseGemfile(content: string): Set<string> {
  const deps = new Set<string>();
  const gemPattern = /^\s*gem\s+["']([A-Za-z0-9_-]+)["']/gm;
  let match: RegExpExecArray | null;
  while ((match = gemPattern.exec(content)) !== null) {
    if (match[1]) {
      deps.add(match[1].toLowerCase());
    }
  }
  return deps;
}

function parseCsproj(content: string): Set<string> {
  const deps = new Set<string>();
  const pkgPattern = /Include=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = pkgPattern.exec(content)) !== null) {
    if (match[1]) {
      deps.add(match[1].toLowerCase());
    }
  }
  if (/Microsoft\.NET\.Sdk\.Web/i.test(content)) {
    deps.add('microsoft.aspnetcore');
  }
  return deps;
}

/**
 * Reads Rust (`Cargo.toml`) and other ecosystem manifests (`go.mod`, `Gemfile`, `composer.json`, `*.csproj`).
 */
export async function readRustAndEcosystemManifests(
  files: readonly ScannedFile[],
  readText: (file: ScannedFile) => Promise<string | null>,
  warnings: TechnologyDetectionWarning[]
): Promise<ParsedDependencyManifest[]> {
  const results: ParsedDependencyManifest[] = [];

  for (const file of files) {
    if (file.status !== 'analyzed') {
      continue;
    }

    if (file.name === 'Cargo.toml') {
      const content = await readText(file);
      if (content !== null) {
        results.push({
          filePath: file.relativePath,
          ecosystem: 'rust',
          dependencies: parseCargoToml(content),
        });
      }
      continue;
    }

    if (file.name === 'go.mod') {
      const content = await readText(file);
      if (content !== null) {
        results.push({
          filePath: file.relativePath,
          ecosystem: 'go',
          dependencies: parseGoMod(content),
        });
      }
      continue;
    }

    if (file.name === 'Gemfile') {
      const content = await readText(file);
      if (content !== null) {
        results.push({
          filePath: file.relativePath,
          ecosystem: 'ruby',
          dependencies: parseGemfile(content),
        });
      }
      continue;
    }

    if (file.extension === '.csproj') {
      const content = await readText(file);
      if (content !== null) {
        results.push({
          filePath: file.relativePath,
          ecosystem: 'dotnet',
          dependencies: parseCsproj(content),
        });
      }
      continue;
    }

    if (file.name === 'composer.json') {
      const content = await readText(file);
      if (content === null) {
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(content);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          const rec = parsed as Record<string, unknown>;
          const deps = new Set<string>();
          for (const section of ['require', 'require-dev']) {
            const rawSection = rec[section];
            if (typeof rawSection === 'object' && rawSection !== null && !Array.isArray(rawSection)) {
              for (const key of Object.keys(rawSection)) {
                deps.add(key.toLowerCase());
              }
            }
          }
          results.push({
            filePath: file.relativePath,
            ecosystem: 'php',
            dependencies: deps,
          });
        }
      } catch (error: unknown) {
        warnings.push({
          code: 'MALFORMED_MANIFEST',
          message: `Malformed JSON in "${file.relativePath}": ${error instanceof Error ? error.message : String(error)}`,
          path: file.relativePath,
          severity: 'warning',
        });
      }
    }
  }

  return results;
}

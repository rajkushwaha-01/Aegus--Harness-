import type { ScannedFile } from '@aegus/contracts';
import type { ParsedDependencyManifest } from '../types/internal-types.js';

function normalizePyPiName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[-_.]+/g, '-');
}

function parseRequirementsTxt(content: string): Set<string> {
  const deps = new Set<string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (line === '' || line.startsWith('-')) {
      continue;
    }
    const match = /^([A-Za-z0-9._-]+)/.exec(line);
    if (match?.[1]) {
      deps.add(normalizePyPiName(match[1]));
    }
  }
  return deps;
}

function parsePyprojectToml(content: string): Set<string> {
  const deps = new Set<string>();
  // Extract quoted dependency strings like "fastapi>=0.110", "django", or poetry keys like fastapi = "^0.110"
  const quotedPattern = /["']([A-Za-z0-9._-]+)(?:\[[^\]]*\])?(?:\s*(?:[<>=!~]=?|@)[^"']*)?["']/g;
  const poetryKeyPattern = /^\s*([A-Za-z0-9._-]+)\s*=\s*(?:["'{])/gm;

  let inDepsSection = false;
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[')) {
      inDepsSection =
        trimmed === '[project]' ||
        trimmed.includes('dependencies') ||
        trimmed === '[tool.poetry.dependencies]' ||
        trimmed === '[tool.poetry.dev-dependencies]';
      continue;
    }
    if (!inDepsSection) {
      continue;
    }
    let m: RegExpExecArray | null;
    quotedPattern.lastIndex = 0;
    while ((m = quotedPattern.exec(trimmed)) !== null) {
      if (m[1]) {
        deps.add(normalizePyPiName(m[1]));
      }
    }
    poetryKeyPattern.lastIndex = 0;
    while ((m = poetryKeyPattern.exec(trimmed)) !== null) {
      if (m[1] && m[1].toLowerCase() !== 'python') {
        deps.add(normalizePyPiName(m[1]));
      }
    }
  }
  return deps;
}

/**
 * Reads Python dependency manifests (`requirements*.txt`, `pyproject.toml`, `Pipfile`).
 */
export async function readPythonManifests(
  files: readonly ScannedFile[],
  readText: (file: ScannedFile) => Promise<string | null>
): Promise<ParsedDependencyManifest[]> {
  const results: ParsedDependencyManifest[] = [];

  for (const file of files) {
    if (file.status !== 'analyzed') {
      continue;
    }

    const isReq = /^requirements.*\.txt$/i.test(file.name);
    const isPyproject = file.name === 'pyproject.toml';
    const isPipfile = file.name === 'Pipfile';

    if (!isReq && !isPyproject && !isPipfile) {
      continue;
    }

    const content = await readText(file);
    if (content === null) {
      continue;
    }

    const dependencies = isReq ? parseRequirementsTxt(content) : parsePyprojectToml(content);
    results.push({
      filePath: file.relativePath,
      ecosystem: 'python',
      dependencies,
    });
  }

  return results;
}

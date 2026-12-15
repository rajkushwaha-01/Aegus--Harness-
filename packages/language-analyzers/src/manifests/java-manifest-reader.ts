import type { ScannedFile } from '@aegus/contracts';
import type { ParsedDependencyManifest } from '../types/internal-types.js';

function parsePomXml(content: string): Set<string> {
  const deps = new Set<string>();
  const dependencyBlockPattern = /<dependency\b[^>]*>([\s\S]*?)<\/dependency>/gi;
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = dependencyBlockPattern.exec(content)) !== null) {
    const block = blockMatch[1] ?? '';
    const groupMatch = /<groupId>\s*([^<\s]+)\s*<\/groupId>/i.exec(block);
    const artifactMatch = /<artifactId>\s*([^<\s]+)\s*<\/artifactId>/i.exec(block);
    if (artifactMatch?.[1]) {
      deps.add(artifactMatch[1].toLowerCase());
      if (groupMatch?.[1]) {
        deps.add(`${groupMatch[1].toLowerCase()}:${artifactMatch[1].toLowerCase()}`);
      }
    }
  }
  return deps;
}

function parseGradle(content: string): Set<string> {
  const deps = new Set<string>();
  const depPattern = /["']([A-Za-z0-9._-]+:[A-Za-z0-9._-]+)(?::[^"']*)?["']/g;
  let match: RegExpExecArray | null;
  while ((match = depPattern.exec(content)) !== null) {
    if (match[1]) {
      const full = match[1].toLowerCase();
      deps.add(full);
      const artifact = full.split(':')[1];
      if (artifact) {
        deps.add(artifact);
      }
    }
  }
  return deps;
}

/**
 * Reads Java build/dependency manifests (`pom.xml`, `build.gradle`, `build.gradle.kts`).
 */
export async function readJavaManifests(
  files: readonly ScannedFile[],
  readText: (file: ScannedFile) => Promise<string | null>
): Promise<ParsedDependencyManifest[]> {
  const results: ParsedDependencyManifest[] = [];

  for (const file of files) {
    if (file.status !== 'analyzed') {
      continue;
    }
    const isPom = file.name === 'pom.xml';
    const isGradle = file.name === 'build.gradle' || file.name === 'build.gradle.kts';
    if (!isPom && !isGradle) {
      continue;
    }

    const content = await readText(file);
    if (content === null) {
      continue;
    }

    results.push({
      filePath: file.relativePath,
      ecosystem: 'java',
      dependencies: isPom ? parsePomXml(content) : parseGradle(content),
    });
  }

  return results;
}

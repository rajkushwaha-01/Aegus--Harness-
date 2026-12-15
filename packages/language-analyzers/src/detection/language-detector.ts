import type { DetectionEvidence, LanguageEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { LANGUAGE_RULES } from '../registry/detection-rules.js';
import type { DetectionContext, LanguageRule } from '../types/internal-types.js';

const LANGUAGE_CONFIG_HINTS: Readonly<Record<string, readonly string[]>> = {
  typescript: ['tsconfig.json'],
  python: ['pyproject.toml', 'requirements.txt'],
  java: ['pom.xml', 'build.gradle', 'build.gradle.kts'],
  rust: ['Cargo.toml'],
  go: ['go.mod'],
  ruby: ['Gemfile'],
  php: ['composer.json'],
};

/**
 * Deterministically detects programming, markup, style, data, and documentation languages
 * from file extensions and configuration evidence.
 */
export function detectLanguages(context: DetectionContext): LanguageEvidence[] {
  const extToRule = new Map<string, LanguageRule>();
  for (const rule of LANGUAGE_RULES) {
    for (const ext of rule.extensions) {
      extToRule.set(ext, rule);
    }
  }

  const stats = new Map<
    string,
    {
      rule: LanguageRule;
      fileCount: number;
      totalBytes: number;
      samplePaths: string[];
      extensionsSeen: Set<string>;
      configPaths: string[];
    }
  >();

  for (const file of context.files) {
    if (file.status !== 'analyzed') {
      continue;
    }

    const rule = extToRule.get(file.extension);
    if (rule) {
      let entry = stats.get(rule.id);
      if (!entry) {
        entry = {
          rule,
          fileCount: 0,
          totalBytes: 0,
          samplePaths: [],
          extensionsSeen: new Set(),
          configPaths: [],
        };
        stats.set(rule.id, entry);
      }
      entry.fileCount += 1;
      entry.totalBytes += file.sizeBytes;
      entry.extensionsSeen.add(file.extension);
      if (entry.samplePaths.length < 3) {
        entry.samplePaths.push(file.relativePath);
      }
    }
  }

  // Attach configuration file evidence only when source files for that language exist
  for (const [langId, configNames] of Object.entries(LANGUAGE_CONFIG_HINTS)) {
    const entry = stats.get(langId);
    if (!entry) {
      continue;
    }
    for (const file of context.files) {
      if (file.status === 'analyzed' && configNames.includes(file.name)) {
        entry.configPaths.push(file.relativePath);
      }
    }
  }

  // Determine primary programming language (never JSON, YAML, Markdown, HTML, CSS, SCSS)
  let primaryLangId: string | undefined;
  let bestCount = -1;
  let bestBytes = -1;

  for (const entry of stats.values()) {
    if (entry.rule.languageKind !== 'programming') {
      continue;
    }
    if (
      entry.fileCount > bestCount ||
      (entry.fileCount === bestCount && entry.totalBytes > bestBytes)
    ) {
      bestCount = entry.fileCount;
      bestBytes = entry.totalBytes;
      primaryLangId = entry.rule.id;
    }
  }

  const results: LanguageEvidence[] = [];
  for (const entry of stats.values()) {
    const evidence: DetectionEvidence[] = [];
    const extList = [...entry.extensionsSeen].sort().join(', ');

    if (entry.samplePaths[0]) {
      evidence.push({
        sourcePath: entry.samplePaths[0],
        evidenceType: 'file_extension',
        description: `Detected ${String(entry.fileCount)} ${entry.rule.displayName} file(s) (${extList})`,
        observedValue: `${extList} (${String(entry.fileCount)} files)`,
      });
    }

    for (const configPath of entry.configPaths) {
      evidence.push({
        sourcePath: configPath,
        evidenceType: 'configuration_file',
        description: `Configuration file supporting ${entry.rule.displayName}`,
        observedValue: configPath,
      });
    }

    results.push({
      technologyId: entry.rule.id,
      displayName: entry.rule.displayName,
      category: 'language',
      ecosystem: entry.rule.ecosystem,
      confidence: calculateHeuristicConfidence(evidence, { fileCount: entry.fileCount }),
      evidence,
      detectionMethod: inferDetectionMethod(evidence),
      languageKind: entry.rule.languageKind,
      fileCount: entry.fileCount,
      totalBytes: entry.totalBytes,
      isPrimary: entry.rule.id === primaryLangId,
    });
  }

  return results.sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) {
      return a.isPrimary ? -1 : 1;
    }
    if (a.languageKind === 'programming' && b.languageKind !== 'programming') {
      return -1;
    }
    if (a.languageKind !== 'programming' && b.languageKind === 'programming') {
      return 1;
    }
    if (b.fileCount !== a.fileCount) {
      return b.fileCount - a.fileCount;
    }
    return a.technologyId.localeCompare(b.technologyId);
  });
}

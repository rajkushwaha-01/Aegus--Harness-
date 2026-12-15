import type { PackageManagerEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';

const PACKAGE_MANAGER_DISPLAY: Readonly<Record<string, string>> = {
  npm: 'npm',
  pnpm: 'pnpm',
  yarn: 'Yarn',
  bun: 'Bun',
};

/**
 * Detects package managers from lockfiles, workspace configs, and `package.json#packageManager`.
 * Flags ambiguity when multiple lockfiles exist within the same ecosystem.
 */
export function detectPackageManagers(
  context: DetectionContext,
  registry: TechnologyRegistry
): PackageManagerEvidence[] {
  const collector = new EvidenceCollector();
  registry.evaluateCategory('package_manager', context, collector);

  // Also check package.json "packageManager" field (e.g. "pnpm@10.0.0")
  for (const pkg of context.packageJsons) {
    if (!pkg.packageManagerField) {
      continue;
    }
    const pmName = pkg.packageManagerField.split('@')[0]?.trim().toLowerCase();
    const displayName = pmName ? PACKAGE_MANAGER_DISPLAY[pmName] : undefined;
    if (pmName && displayName) {
      collector.add({
        ruleId: pmName,
        displayName,
        category: 'package_manager',
        ecosystem: 'javascript',
        evidence: {
          sourcePath: pkg.filePath,
          evidenceType: 'configuration_file',
          description: `Declared packageManager "${pkg.packageManagerField}" in ${pkg.filePath}`,
          observedValue: pkg.packageManagerField,
        },
      });
    }
  }

  const groups = collector.getByCategory('package_manager');

  // Detect ecosystems with multiple lockfiles
  const lockfileManagersByEcosystem = new Map<string, string[]>();
  for (const group of groups) {
    const hasLockfile = group.evidence.some((e) => e.evidenceType === 'lockfile');
    if (hasLockfile) {
      const list = lockfileManagersByEcosystem.get(group.ecosystem) ?? [];
      list.push(group.technologyId);
      lockfileManagersByEcosystem.set(group.ecosystem, list);
    }
  }

  const ambiguousEcosystems = new Set<string>();
  for (const [ecosystem, ids] of lockfileManagersByEcosystem.entries()) {
    if (ids.length > 1) {
      ambiguousEcosystems.add(ecosystem);
      context.warnings.push({
        code: 'AMBIGUOUS_PACKAGE_MANAGER',
        message: `Multiple lockfiles detected for ${ecosystem} ecosystem (${ids.join(', ')})`,
        path: '',
        severity: 'warning',
      });
    }
  }

  return groups.map((group) => {
    const isAmbiguous =
      ambiguousEcosystems.has(group.ecosystem) &&
      group.evidence.some((e) => e.evidenceType === 'lockfile');

    return {
      technologyId: group.technologyId,
      displayName: group.displayName,
      category: 'package_manager',
      ecosystem: group.ecosystem,
      confidence: calculateHeuristicConfidence(group.evidence),
      evidence: group.evidence,
      detectionMethod: inferDetectionMethod(group.evidence),
      ambiguous: isAmbiguous,
    };
  });
}

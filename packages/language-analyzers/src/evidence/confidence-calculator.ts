import type { DetectionEvidence, DetectionMethod, EvidenceType } from '@aegus/contracts';

const EVIDENCE_BASE_WEIGHTS: Record<EvidenceType, number> = {
  lockfile: 0.55,
  configuration_file: 0.45,
  manifest_dependency: 0.45,
  dev_dependency: 0.35,
  file_extension: 0.4,
  source_pattern: 0.25,
};

/**
 * Computes a transparent, deterministic heuristic confidence score in [0, 0.98]
 * based on the strongest evidence type plus bonuses for independent evidence types and sources.
 */
export function calculateHeuristicConfidence(
  evidence: readonly DetectionEvidence[],
  extraOptions: { readonly fileCount?: number } = {}
): number {
  if (evidence.length === 0) {
    return 0;
  }

  let maxWeight = 0;
  const distinctTypes = new Set<EvidenceType>();
  const distinctSources = new Set<string>();

  for (const item of evidence) {
    distinctTypes.add(item.evidenceType);
    distinctSources.add(item.sourcePath);

    let weight = EVIDENCE_BASE_WEIGHTS[item.evidenceType];
    if (item.evidenceType === 'file_extension' && extraOptions.fileCount !== undefined) {
      if (extraOptions.fileCount >= 10) {
        weight = 0.65;
      } else if (extraOptions.fileCount >= 3) {
        weight = 0.55;
      }
    }
    if (weight > maxWeight) {
      maxWeight = weight;
    }
  }

  const extraTypeBonus = Math.max(0, distinctTypes.size - 1) * 0.15;
  const extraSourceBonus = Math.min(0.2, Math.max(0, distinctSources.size - 1) * 0.05);
  const raw = Math.min(0.98, maxWeight + extraTypeBonus + extraSourceBonus);

  return Math.round(raw * 100) / 100;
}

/**
 * Selects the {@link DetectionMethod} summarizing a set of evidence records.
 */
export function inferDetectionMethod(evidence: readonly DetectionEvidence[]): DetectionMethod {
  const types = new Set(evidence.map((e) => e.evidenceType));
  if (types.size > 1) {
    return 'deterministic_multi_signal';
  }
  const only = [...types][0];
  switch (only) {
    case 'file_extension':
      return 'deterministic_extension';
    case 'lockfile':
      return 'deterministic_lockfile';
    case 'configuration_file':
      return 'deterministic_config';
    case 'manifest_dependency':
    case 'dev_dependency':
    default:
      return 'deterministic_manifest';
  }
}

import type { LibraryEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';

/**
 * Detects declared libraries from manifests and configuration files.
 * All detections in Phase 3 carry `usageStatus: 'declared_only'`.
 */
export function detectLibraries(
  context: DetectionContext,
  registry: TechnologyRegistry
): LibraryEvidence[] {
  const collector = new EvidenceCollector();
  registry.evaluateCategory('library', context, collector);

  return collector.getByCategory('library').map((group) => ({
    technologyId: group.technologyId,
    displayName: group.displayName,
    category: 'library',
    ecosystem: group.ecosystem,
    confidence: calculateHeuristicConfidence(group.evidence),
    evidence: group.evidence,
    detectionMethod: inferDetectionMethod(group.evidence),
    usageStatus: 'declared_only',
  }));
}

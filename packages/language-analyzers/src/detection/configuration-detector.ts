import type { ConfigurationEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';

/**
 * Detects project tooling configurations (tsconfig, ESLint, Prettier, Docker, CI, test runners).
 */
export function detectConfigurations(
  context: DetectionContext,
  registry: TechnologyRegistry
): ConfigurationEvidence[] {
  const collector = new EvidenceCollector();
  registry.evaluateCategory('configuration', context, collector);

  return collector.getByCategory('configuration').map((group) => ({
    technologyId: group.technologyId,
    displayName: group.displayName,
    category: 'configuration',
    ecosystem: group.ecosystem,
    confidence: calculateHeuristicConfidence(group.evidence),
    evidence: group.evidence,
    detectionMethod: inferDetectionMethod(group.evidence),
  }));
}

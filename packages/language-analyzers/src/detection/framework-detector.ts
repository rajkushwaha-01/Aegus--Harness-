import type { FrameworkEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';

/**
 * Detects frameworks from manifest dependencies and framework configuration files.
 */
export function detectFrameworks(
  context: DetectionContext,
  registry: TechnologyRegistry
): FrameworkEvidence[] {
  const collector = new EvidenceCollector();
  registry.evaluateCategory('framework', context, collector);

  return collector.getByCategory('framework').map((group) => ({
    technologyId: group.technologyId,
    displayName: group.displayName,
    category: 'framework',
    ecosystem: group.ecosystem,
    confidence: calculateHeuristicConfidence(group.evidence),
    evidence: group.evidence,
    detectionMethod: inferDetectionMethod(group.evidence),
  }));
}

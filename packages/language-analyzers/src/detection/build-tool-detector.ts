import type { BuildToolEvidence } from '@aegus/contracts';
import {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from '../evidence/confidence-calculator.js';
import { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';

/**
 * Detects build tools from dependencies and build configuration files.
 */
export function detectBuildTools(
  context: DetectionContext,
  registry: TechnologyRegistry
): BuildToolEvidence[] {
  const collector = new EvidenceCollector();
  registry.evaluateCategory('build_tool', context, collector);

  return collector.getByCategory('build_tool').map((group) => ({
    technologyId: group.technologyId,
    displayName: group.displayName,
    category: 'build_tool',
    ecosystem: group.ecosystem,
    confidence: calculateHeuristicConfidence(group.evidence),
    evidence: group.evidence,
    detectionMethod: inferDetectionMethod(group.evidence),
  }));
}

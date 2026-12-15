import type { DetectionEvidence, TechnologyCategory } from '@aegus/contracts';
import type { TechnologySignalMatch } from '../types/internal-types.js';

export interface CollectedTechnologyGroup {
  readonly technologyId: string;
  readonly displayName: string;
  readonly category: TechnologyCategory;
  readonly ecosystem: string;
  readonly evidence: DetectionEvidence[];
}

/**
 * Aggregates and deduplicates evidence records per `(category, technologyId)`.
 */
export class EvidenceCollector {
  private readonly groups = new Map<string, CollectedTechnologyGroup>();

  public add(match: TechnologySignalMatch): void {
    const key = `${match.category}:${match.ruleId}`;
    let group = this.groups.get(key);
    if (!group) {
      group = {
        technologyId: match.ruleId,
        displayName: match.displayName,
        category: match.category,
        ecosystem: match.ecosystem,
        evidence: [],
      };
      this.groups.set(key, group);
    }

    const isDuplicate = group.evidence.some(
      (e) =>
        e.sourcePath === match.evidence.sourcePath &&
        e.evidenceType === match.evidence.evidenceType &&
        e.observedValue === match.evidence.observedValue
    );
    if (!isDuplicate) {
      group.evidence.push(match.evidence);
    }
  }

  public getByCategory(category: TechnologyCategory): CollectedTechnologyGroup[] {
    return [...this.groups.values()]
      .filter((g) => g.category === category)
      .sort((a, b) => a.technologyId.localeCompare(b.technologyId));
  }
}

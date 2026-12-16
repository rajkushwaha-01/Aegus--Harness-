import type { ProjectGraphEdge } from '@aegus/contracts';

/**
 * Stores edges by ID, merging evidence on duplicate `(type, source, target)` edges.
 */
export class EdgeRegistry {
  private readonly edges = new Map<string, ProjectGraphEdge>();

  public register(edge: ProjectGraphEdge): void {
    const existing = this.edges.get(edge.id);
    if (!existing) {
      this.edges.set(edge.id, edge);
      return;
    }

    const mergedEvidence = [...existing.evidence];
    for (const ev of edge.evidence) {
      const dup = mergedEvidence.some(
        (m) =>
          m.sourcePath === ev.sourcePath &&
          m.source === ev.source &&
          m.description === ev.description
      );
      if (!dup) {
        mergedEvidence.push(ev);
      }
    }

    this.edges.set(edge.id, {
      ...existing,
      evidence: mergedEvidence,
      confidence: Math.max(existing.confidence, edge.confidence),
    });
  }

  public getAll(): ProjectGraphEdge[] {
    return [...this.edges.values()];
  }
}

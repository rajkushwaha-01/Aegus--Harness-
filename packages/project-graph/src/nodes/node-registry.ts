import type { GraphValidationWarning, ProjectGraphNode } from '@aegus/contracts';

/**
 * Stores nodes by ID with duplicate-prevention and O(1) lookup.
 */
export class NodeRegistry {
  private readonly nodes = new Map<string, ProjectGraphNode>();
  private readonly warnings: GraphValidationWarning[];

  public constructor(warnings: GraphValidationWarning[]) {
    this.warnings = warnings;
  }

  public register(node: ProjectGraphNode): boolean {
    if (this.nodes.has(node.id)) {
      this.warnings.push({
        code: 'DUPLICATE_NODE_ID',
        message: `Duplicate node ID skipped: ${node.id}`,
        nodeId: node.id,
        severity: 'warning',
      });
      return false;
    }
    this.nodes.set(node.id, node);
    return true;
  }

  public get(id: string): ProjectGraphNode | undefined {
    return this.nodes.get(id);
  }

  public has(id: string): boolean {
    return this.nodes.has(id);
  }

  public getAll(): ProjectGraphNode[] {
    return [...this.nodes.values()];
  }
}

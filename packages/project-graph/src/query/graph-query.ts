import type {
  ProjectGraph,
  ProjectGraphEdge,
  ProjectGraphNode,
  ProjectGraphNodeType,
} from '@aegus/contracts';
import { findCircularDependencies } from '../analysis/circular-dependency-analyzer.js';
import { analyzeGraphConnectivity } from '../analysis/connectivity-analyzer.js';
import { analyzeNodeDependencies } from '../analysis/dependency-analyzer.js';
import { analyzeNodeImpact } from '../analysis/impact-analyzer.js';
import type {
  CircularDependencyCycle,
  ConnectivityReport,
  DependencySummary,
  ImpactAnalysisResult,
  ProjectGraphQuery,
} from '../models/graph-types.js';
import { buildAdjacencyIndex, type GraphAdjacencyIndex } from './graph-traversal.js';

/**
 * Indexed, deterministic query engine over an in-memory {@link ProjectGraph}.
 */
export class InMemoryProjectGraphQuery implements ProjectGraphQuery {
  public readonly graph: ProjectGraph;
  private readonly index: GraphAdjacencyIndex;
  private readonly nodesByPath = new Map<string, ProjectGraphNode[]>();
  private readonly nodesByType = new Map<ProjectGraphNodeType, ProjectGraphNode[]>();
  private cachedCycles: CircularDependencyCycle[] | undefined;

  public constructor(graph: ProjectGraph) {
    this.graph = graph;
    this.index = buildAdjacencyIndex(graph.nodes, graph.edges);

    for (const node of graph.nodes) {
      if (node.relativePath !== null) {
        const list = this.nodesByPath.get(node.relativePath) ?? [];
        list.push(node);
        this.nodesByPath.set(node.relativePath, list);
      }

      const byType = this.nodesByType.get(node.type) ?? [];
      byType.push(node);
      this.nodesByType.set(node.type, byType);
    }
  }

  public getNode(id: string): ProjectGraphNode | undefined {
    return this.index.nodeById.get(id);
  }

  public getOutgoingEdges(id: string): readonly ProjectGraphEdge[] {
    return this.index.outgoingById.get(id) ?? [];
  }

  public getIncomingEdges(id: string): readonly ProjectGraphEdge[] {
    return this.index.incomingById.get(id) ?? [];
  }

  public getDependencies(id: string): readonly ProjectGraphNode[] {
    return this.analyzeDependencies(id)?.directDependencies ?? [];
  }

  public getDependents(id: string): readonly ProjectGraphNode[] {
    return this.analyzeDependencies(id)?.reverseDependencies ?? [];
  }

  public getNeighbors(id: string): readonly ProjectGraphNode[] {
    const seen = new Set<string>();
    const neighbors: ProjectGraphNode[] = [];

    for (const edge of this.getOutgoingEdges(id)) {
      const target = this.getNode(edge.targetNodeId);
      if (target && !seen.has(target.id)) {
        seen.add(target.id);
        neighbors.push(target);
      }
    }
    for (const edge of this.getIncomingEdges(id)) {
      const source = this.getNode(edge.sourceNodeId);
      if (source && !seen.has(source.id)) {
        seen.add(source.id);
        neighbors.push(source);
      }
    }
    return neighbors.sort((a, b) => a.id.localeCompare(b.id));
  }

  public findNodesByPath(relativePath: string): readonly ProjectGraphNode[] {
    return this.nodesByPath.get(relativePath) ?? [];
  }

  public findNodesByType(type: ProjectGraphNodeType): readonly ProjectGraphNode[] {
    return this.nodesByType.get(type) ?? [];
  }

  public findCycles(): readonly CircularDependencyCycle[] {
    if (this.cachedCycles === undefined) {
      this.cachedCycles = findCircularDependencies(this.graph.nodes, this.graph.edges);
    }
    return this.cachedCycles;
  }

  public analyzeDependencies(id: string): DependencySummary | undefined {
    return analyzeNodeDependencies(
      id,
      this.index.nodeById,
      this.index.outgoingById,
      this.index.incomingById
    );
  }

  public analyzeConnectivity(): ConnectivityReport {
    return analyzeGraphConnectivity(
      this.graph.nodes,
      this.graph.edges,
      this.index.outgoingById,
      this.index.incomingById
    );
  }

  public analyzeImpact(id: string): ImpactAnalysisResult | undefined {
    return analyzeNodeImpact(id, this.index.nodeById, this.index.incomingById);
  }
}

export function createGraphQuery(graph: ProjectGraph): ProjectGraphQuery {
  return new InMemoryProjectGraphQuery(graph);
}

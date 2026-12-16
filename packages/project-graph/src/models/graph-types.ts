import type {
  GraphEvidenceRecord,
  ProjectGraph,
  ProjectGraphEdge,
  ProjectGraphNode,
  ProjectGraphNodeType,
} from '@aegus/contracts';

export interface DependencySummary {
  readonly fileNodeId: string;
  readonly relativePath: string | null;
  readonly directDependencies: readonly ProjectGraphNode[];
  readonly reverseDependencies: readonly ProjectGraphNode[];
  readonly outgoingCount: number;
  readonly incomingCount: number;
  readonly externalPackages: readonly ProjectGraphNode[];
}

export interface CircularDependencyCycle {
  readonly cycleId: string;
  readonly nodeIds: readonly string[];
  readonly filePaths: readonly string[];
  readonly evidence: readonly GraphEvidenceRecord[];
}

export interface ConnectivityReport {
  readonly connectedComponents: readonly (readonly string[])[];
  readonly isolatedFileIds: readonly string[];
  readonly outsideAnalysisScopeFileIds: readonly string[];
  readonly unreferencedSymbolIds: readonly string[];
  readonly mostConnectedFiles: readonly {
    readonly nodeId: string;
    readonly relativePath: string | null;
    readonly totalDegree: number;
  }[];
}

export interface ImpactedItem {
  readonly node: ProjectGraphNode;
  readonly depth: number;
  readonly evidence: readonly GraphEvidenceRecord[];
}

export interface ImpactAnalysisResult {
  readonly targetNodeId: string;
  readonly estimationDisclaimer: 'statically_estimated_not_runtime_guaranteed';
  readonly directDependents: readonly ImpactedItem[];
  readonly transitiveDependents: readonly ImpactedItem[];
  readonly relatedSymbols: readonly ProjectGraphNode[];
  readonly affectedModules: readonly ProjectGraphNode[];
  readonly maxDepth: number;
}

export interface ProjectGraphQuery {
  readonly graph: ProjectGraph;
  getNode(id: string): ProjectGraphNode | undefined;
  getOutgoingEdges(id: string): readonly ProjectGraphEdge[];
  getIncomingEdges(id: string): readonly ProjectGraphEdge[];
  getDependencies(id: string): readonly ProjectGraphNode[];
  getDependents(id: string): readonly ProjectGraphNode[];
  getNeighbors(id: string): readonly ProjectGraphNode[];
  findNodesByPath(relativePath: string): readonly ProjectGraphNode[];
  findNodesByType(type: ProjectGraphNodeType): readonly ProjectGraphNode[];
  findCycles(): readonly CircularDependencyCycle[];
  analyzeDependencies(id: string): DependencySummary | undefined;
  analyzeConnectivity(): ConnectivityReport;
  analyzeImpact(id: string): ImpactAnalysisResult | undefined;
}

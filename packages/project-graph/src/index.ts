export {
  DeterministicProjectGraphBuilder,
  PROJECT_GRAPH_VERSION,
  type ProjectGraphBuilder,
  type ProjectGraphBuildOptions,
} from './engine/graph-builder.js';

export { validateProjectGraph, type GraphValidationOutput } from './engine/graph-validator.js';
export { normalizeGraphEntities } from './engine/graph-normalizer.js';

export { InMemoryProjectGraphQuery, createGraphQuery } from './query/graph-query.js';
export { buildAdjacencyIndex, type GraphAdjacencyIndex } from './query/graph-traversal.js';

export { findCircularDependencies } from './analysis/circular-dependency-analyzer.js';
export { analyzeNodeDependencies } from './analysis/dependency-analyzer.js';
export { analyzeGraphConnectivity } from './analysis/connectivity-analyzer.js';
export { analyzeNodeImpact } from './analysis/impact-analyzer.js';

export { findStronglyConnectedComponents } from './algorithms/strongly-connected-components.js';
export { topologicalSort, type TopologicalSortResult } from './algorithms/topological-sort.js';

export type {
  DependencySummary,
  CircularDependencyCycle,
  ConnectivityReport,
  ImpactedItem,
  ImpactAnalysisResult,
  ProjectGraphQuery,
} from './models/graph-types.js';

import path from 'node:path';
import {
  type GraphValidationWarning,
  type ProjectGraph,
  type ProjectGraphInput,
  ProjectGraphInputSchema,
  ProjectGraphSchema,
} from '@aegus/contracts';
import { createLogger, type Logger } from '@aegus/telemetry';
import { findCircularDependencies } from '../analysis/circular-dependency-analyzer.js';
import { analyzeGraphConnectivity } from '../analysis/connectivity-analyzer.js';
import { createGraphEdge } from '../edges/edge-factory.js';
import { EdgeRegistry } from '../edges/edge-registry.js';
import { createGraphNode } from '../nodes/node-factory.js';
import { NodeRegistry } from '../nodes/node-registry.js';
import { buildAdjacencyIndex } from '../query/graph-traversal.js';
import {
  computeRootLabels,
  createPortableWorkspaceId,
  makeConfigNodeId,
  makeDirectoryNodeId,
  makeFileNodeId,
  makePackageNodeId,
  makeSymbolNodeId,
  makeWorkspaceNodeId,
} from '../utils/stable-id.js';
import { normalizeGraphEntities } from './graph-normalizer.js';
import { validateProjectGraph } from './graph-validator.js';

export const PROJECT_GRAPH_VERSION = '1.0.0';

export interface ProjectGraphBuildOptions {
  readonly signal?: AbortSignal;
}

/**
 * Public interface for building a deterministic in-memory {@link ProjectGraph}.
 */
export interface ProjectGraphBuilder {
  build(input: ProjectGraphInput, options?: ProjectGraphBuildOptions): Promise<ProjectGraph>;
}

/**
 * Deterministic Project Graph builder consuming ScanResult, TechnologyDetectionResult,
 * and SourceAnalysisResult without re-scanning the filesystem or reparsing ASTs.
 */
export class DeterministicProjectGraphBuilder implements ProjectGraphBuilder {
  private readonly logger: Logger;

  public constructor(options: { readonly logger?: Logger } = {}) {
    this.logger = options.logger ?? createLogger({ component: 'project-graph' });
  }

  public async build(
    input: ProjectGraphInput,
    options: ProjectGraphBuildOptions = {}
  ): Promise<ProjectGraph> {
    await Promise.resolve();
    const startMs = performance.now();

    const parsed = ProjectGraphInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(
        `Invalid ProjectGraphInput: ${parsed.error.issues.map((i) => i.message).join('; ')}`
      );
    }

    const { scanResult, technologyResult, sourceAnalysisResult } = parsed.data;
    const rootLabels = computeRootLabels(scanResult.workspaceRoots);
    const workspaceId = parsed.data.workspaceId ?? createPortableWorkspaceId(rootLabels);
    const createdAt = scanResult.completedAt;

    const warnings: GraphValidationWarning[] = [];

    if (options.signal?.aborted) {
      return ProjectGraphSchema.parse({
        graphVersion: PROJECT_GRAPH_VERSION,
        workspaceId,
        scanId: scanResult.scanId,
        createdAt,
        nodes: [],
        edges: [],
        warnings: [
          {
            code: 'GRAPH_BUILD_CANCELLED',
            message: 'Project graph build was cancelled',
            severity: 'warning',
          },
        ],
        statistics: {
          nodeCount: 0,
          edgeCount: 0,
          fileCount: 0,
          directoryCount: 0,
          symbolCount: 0,
          packageCount: 0,
          configurationCount: 0,
          cycleCount: 0,
          isolatedFileCount: 0,
          durationMs: 0,
        },
        status: 'cancelled',
      });
    }

    if (scanResult.status === 'failed' || scanResult.status === 'cancelled') {
      return ProjectGraphSchema.parse({
        graphVersion: PROJECT_GRAPH_VERSION,
        workspaceId,
        scanId: scanResult.scanId,
        createdAt,
        nodes: [],
        edges: [],
        warnings: [
          {
            code: 'SCAN_UNAVAILABLE',
            message: `Cannot build full graph from scan with status "${scanResult.status}"`,
            severity: scanResult.status === 'failed' ? 'error' : 'warning',
          },
        ],
        statistics: {
          nodeCount: 0,
          edgeCount: 0,
          fileCount: 0,
          directoryCount: 0,
          symbolCount: 0,
          packageCount: 0,
          configurationCount: 0,
          cycleCount: 0,
          isolatedFileCount: 0,
          durationMs: 0,
        },
        status: scanResult.status,
      });
    }

    const nodeRegistry = new NodeRegistry(warnings);
    const edgeRegistry = new EdgeRegistry();
    const isMultiRoot = scanResult.workspaceRoots.length > 1;

    // 1. Workspace root nodes
    const workspaceNodeIds: string[] = [];
    for (const label of rootLabels) {
      const wsNodeId = makeWorkspaceNodeId(label);
      workspaceNodeIds.push(wsNodeId);
      nodeRegistry.register(
        createGraphNode({
          id: wsNodeId,
          type: 'WORKSPACE',
          label,
          workspaceId,
          relativePath: isMultiRoot ? label : '.',
          metadata: { multiRoot: isMultiRoot },
          evidence: [{ sourcePath: '.', source: 'scanner', description: 'Scanned workspace root' }],
          createdAt,
        })
      );
    }

    const primaryWorkspaceNodeId = workspaceNodeIds[0] ?? makeWorkspaceNodeId('root');

    const resolveParentWorkspaceNodeId = (relPath: string): string => {
      if (!isMultiRoot) {
        return primaryWorkspaceNodeId;
      }
      const firstSeg = relPath.split('/')[0] ?? '';
      const idx = rootLabels.indexOf(firstSeg);
      return idx >= 0 ? (workspaceNodeIds[idx] ?? primaryWorkspaceNodeId) : primaryWorkspaceNodeId;
    };

    // 2. Directory nodes & CONTAINS edges
    for (const dir of scanResult.directories) {
      if (options.signal?.aborted) {
        break;
      }
      const dirId = makeDirectoryNodeId(dir.relativePath);
      nodeRegistry.register(
        createGraphNode({
          id: dirId,
          type: 'DIRECTORY',
          label: dir.name,
          workspaceId,
          relativePath: dir.relativePath,
          metadata: { depth: dir.depth },
          evidence: [
            {
              sourcePath: dir.relativePath,
              source: 'scanner',
              description: 'Discovered directory',
            },
          ],
          createdAt,
        })
      );

      const parentRel = path.posix.dirname(dir.relativePath);
      const parentWsId = resolveParentWorkspaceNodeId(dir.relativePath);
      const parentId =
        parentRel === '.' || (isMultiRoot && rootLabels.includes(parentRel))
          ? parentWsId
          : makeDirectoryNodeId(parentRel);

      if (nodeRegistry.has(parentId)) {
        edgeRegistry.register(
          createGraphEdge({
            type: 'CONTAINS',
            sourceNodeId: parentId,
            targetNodeId: dirId,
            evidence: [
              {
                sourcePath: dir.relativePath,
                source: 'scanner',
                description: 'Directory containment',
              },
            ],
            confidence: 1,
          })
        );
      }
    }

    // 3. File nodes & CONTAINS edges
    const analyzedFileSet = new Set<string>(
      sourceAnalysisResult?.analyzedFiles.map((f) => f.filePath) ?? []
    );

    for (const file of scanResult.files) {
      if (options.signal?.aborted) {
        break;
      }
      const fileId = makeFileNodeId(file.relativePath);
      nodeRegistry.register(
        createGraphNode({
          id: fileId,
          type: 'FILE',
          label: file.name,
          workspaceId,
          relativePath: file.relativePath,
          metadata: {
            extension: file.extension,
            sizeBytes: file.sizeBytes,
            scanStatus: file.status,
            astAnalyzed: analyzedFileSet.has(file.relativePath),
          },
          evidence: [
            {
              sourcePath: file.relativePath,
              source: 'scanner',
              description: `Scanned file (${file.status})`,
            },
          ],
          createdAt,
        })
      );

      const parentRel = path.posix.dirname(file.relativePath);
      const parentWsId = resolveParentWorkspaceNodeId(file.relativePath);
      const parentId =
        parentRel === '.' || (isMultiRoot && rootLabels.includes(parentRel))
          ? parentWsId
          : makeDirectoryNodeId(parentRel);

      if (nodeRegistry.has(parentId)) {
        edgeRegistry.register(
          createGraphEdge({
            type: 'CONTAINS',
            sourceNodeId: parentId,
            targetNodeId: fileId,
            evidence: [
              {
                sourcePath: file.relativePath,
                source: 'scanner',
                description: 'File containment',
              },
            ],
            confidence: 1,
          })
        );
      }
    }

    // 4. Configuration & Package nodes from TechnologyDetectionResult
    if (technologyResult) {
      for (const cfg of technologyResult.configurations) {
        for (const ev of cfg.evidence) {
          const cfgId = makeConfigNodeId(cfg.technologyId, ev.sourcePath);
          nodeRegistry.register(
            createGraphNode({
              id: cfgId,
              type: 'CONFIGURATION',
              label: cfg.displayName,
              workspaceId,
              relativePath: ev.sourcePath,
              metadata: {
                technologyId: cfg.technologyId,
                ecosystem: cfg.ecosystem,
              },
              evidence: [
                {
                  sourcePath: ev.sourcePath,
                  source: 'technology_detector',
                  description: ev.description,
                },
              ],
              createdAt,
            })
          );

          edgeRegistry.register(
            createGraphEdge({
              type: 'CONFIGURES',
              sourceNodeId: cfgId,
              targetNodeId: resolveParentWorkspaceNodeId(ev.sourcePath),
              evidence: [
                {
                  sourcePath: ev.sourcePath,
                  source: 'technology_detector',
                  description: ev.description,
                },
              ],
              confidence: cfg.confidence,
            })
          );
        }
      }

      const declaredTechs = [...technologyResult.frameworks, ...technologyResult.libraries];
      for (const tech of declaredTechs) {
        const depEvidence = tech.evidence.filter(
          (e) => e.evidenceType === 'manifest_dependency' || e.evidenceType === 'dev_dependency'
        );
        if (depEvidence.length === 0) {
          continue;
        }
        const pkgId = makePackageNodeId(tech.ecosystem, tech.technologyId);
        nodeRegistry.register(
          createGraphNode({
            id: pkgId,
            type: 'PACKAGE',
            label: tech.displayName,
            workspaceId,
            relativePath: null,
            metadata: {
              ecosystem: tech.ecosystem,
              category: tech.category,
            },
            evidence: depEvidence.map((e) => ({
              sourcePath: e.sourcePath,
              source: 'technology_detector',
              description: e.description,
            })),
            createdAt,
          })
        );

        const firstEv = depEvidence[0];
        if (firstEv) {
          edgeRegistry.register(
            createGraphEdge({
              type: 'DEPENDS_ON',
              sourceNodeId: resolveParentWorkspaceNodeId(firstEv.sourcePath),
              targetNodeId: pkgId,
              evidence: [
                {
                  sourcePath: firstEv.sourcePath,
                  source: 'technology_detector',
                  description: firstEv.description,
                },
              ],
              confidence: tech.confidence,
            })
          );
        }
      }
    }

    // 5. Symbol nodes, DEFINES, EXPORTS, IMPORTS, RE_EXPORTS, and resolved CALLS from SourceAnalysisResult
    if (sourceAnalysisResult) {
      const symbolNodeIdByAstId = new Map<string, string>();
      const exportedSymbolsByFileAndName = new Map<string, string>();

      for (const fileAnalysis of sourceAnalysisResult.analyzedFiles) {
        if (options.signal?.aborted) {
          break;
        }
        const fileNodeId = makeFileNodeId(fileAnalysis.filePath);

        for (const sym of fileAnalysis.symbols) {
          const symNodeId = makeSymbolNodeId(sym.id);
          symbolNodeIdByAstId.set(sym.id, symNodeId);

          if (sym.exported) {
            exportedSymbolsByFileAndName.set(`${fileAnalysis.filePath}::${sym.name}`, symNodeId);
          }

          nodeRegistry.register(
            createGraphNode({
              id: symNodeId,
              type: 'SYMBOL',
              label: sym.name,
              workspaceId,
              relativePath: sym.filePath,
              metadata: {
                kind: sym.kind,
                startLine: sym.startLine,
                endLine: sym.endLine,
                exported: sym.exported,
                modifiers: sym.modifiers,
                ...(sym.signature !== undefined ? { signature: sym.signature } : {}),
              },
              evidence: [
                {
                  sourcePath: sym.filePath,
                  source: 'ast_analyzer',
                  description: `Defined ${sym.kind} "${sym.name}" at line ${String(sym.startLine)}`,
                },
              ],
              createdAt,
            })
          );

          if (nodeRegistry.has(fileNodeId)) {
            edgeRegistry.register(
              createGraphEdge({
                type: 'DEFINES',
                sourceNodeId: fileNodeId,
                targetNodeId: symNodeId,
                evidence: [
                  {
                    sourcePath: sym.filePath,
                    source: 'ast_analyzer',
                    description: `File defines ${sym.kind} "${sym.name}"`,
                  },
                ],
                confidence: 1,
                sourceLocation: { filePath: sym.filePath, line: sym.startLine },
              })
            );
          }
        }
      }

      // Imports, Exports, Re-exports, and Resolved Calls
      for (const fileAnalysis of sourceAnalysisResult.analyzedFiles) {
        if (options.signal?.aborted) {
          break;
        }
        const fileNodeId = makeFileNodeId(fileAnalysis.filePath);

        for (const imp of fileAnalysis.imports) {
          if (imp.resolutionStatus === 'resolved_local' && imp.resolvedPath !== null) {
            const targetFileId = makeFileNodeId(imp.resolvedPath);
            if (nodeRegistry.has(targetFileId) && fileNodeId !== targetFileId) {
              edgeRegistry.register(
                createGraphEdge({
                  type: 'IMPORTS',
                  sourceNodeId: fileNodeId,
                  targetNodeId: targetFileId,
                  evidence: [
                    {
                      sourcePath: fileAnalysis.filePath,
                      source: 'ast_analyzer',
                      description: `Imports "${imp.specifier}" (${imp.kind})`,
                    },
                  ],
                  confidence: 1,
                  sourceLocation: { filePath: fileAnalysis.filePath, line: imp.line },
                })
              );
            }
          } else if (imp.resolutionStatus === 'external_package') {
            const pkgName = imp.specifier.startsWith('@')
              ? imp.specifier.split('/').slice(0, 2).join('/')
              : (imp.specifier.split('/')[0] ?? imp.specifier);
            const pkgId = makePackageNodeId('javascript', pkgName);
            if (!nodeRegistry.has(pkgId)) {
              nodeRegistry.register(
                createGraphNode({
                  id: pkgId,
                  type: 'PACKAGE',
                  label: pkgName,
                  workspaceId,
                  relativePath: null,
                  metadata: { ecosystem: 'javascript', category: 'external_import' },
                  evidence: [
                    {
                      sourcePath: fileAnalysis.filePath,
                      source: 'ast_analyzer',
                      description: `Imported external package "${pkgName}"`,
                    },
                  ],
                  createdAt,
                })
              );
            }
            edgeRegistry.register(
              createGraphEdge({
                type: 'DEPENDS_ON',
                sourceNodeId: fileNodeId,
                targetNodeId: pkgId,
                evidence: [
                  {
                    sourcePath: fileAnalysis.filePath,
                    source: 'ast_analyzer',
                    description: `Imports external package "${imp.specifier}"`,
                  },
                ],
                confidence: 0.95,
                sourceLocation: { filePath: fileAnalysis.filePath, line: imp.line },
              })
            );
          } else if (imp.resolutionStatus === 'unresolved_local') {
            warnings.push({
              code: 'UNRESOLVED_LOCAL_IMPORT',
              message: `Unresolved local import "${imp.specifier}" in "${fileAnalysis.filePath}" at line ${String(imp.line)}`,
              nodeId: fileNodeId,
              severity: 'warning',
            });
          }
        }

        for (const exp of fileAnalysis.exports) {
          if (
            (exp.kind === 'reexport' || exp.kind === 'namespace_reexport') &&
            exp.reexportSpecifier !== null &&
            (exp.reexportSpecifier.startsWith('./') || exp.reexportSpecifier.startsWith('../'))
          ) {
            const base = path.posix.normalize(
              path.posix.join(path.posix.dirname(fileAnalysis.filePath), exp.reexportSpecifier)
            );
            const candidates = [
              base,
              `${base}.ts`,
              `${base}.tsx`,
              `${base}.js`,
              `${base}.jsx`,
              `${base}/index.ts`,
              `${base}/index.tsx`,
              `${base}/index.js`,
            ];
            for (const candidate of candidates) {
              const targetFileId = makeFileNodeId(candidate);
              if (nodeRegistry.has(targetFileId) && targetFileId !== fileNodeId) {
                edgeRegistry.register(
                  createGraphEdge({
                    type: 'RE_EXPORTS',
                    sourceNodeId: fileNodeId,
                    targetNodeId: targetFileId,
                    evidence: [
                      {
                        sourcePath: fileAnalysis.filePath,
                        source: 'ast_analyzer',
                        description: `Re-exports "${exp.name}" from "${exp.reexportSpecifier}"`,
                      },
                    ],
                    confidence: 1,
                    sourceLocation: { filePath: fileAnalysis.filePath, line: exp.line },
                  })
                );
                break;
              }
            }
          }

          if (exp.localName !== null) {
            const symNodeId = exportedSymbolsByFileAndName.get(
              `${fileAnalysis.filePath}::${exp.localName}`
            );
            if (symNodeId && nodeRegistry.has(symNodeId)) {
              edgeRegistry.register(
                createGraphEdge({
                  type: 'EXPORTS',
                  sourceNodeId: fileNodeId,
                  targetNodeId: symNodeId,
                  evidence: [
                    {
                      sourcePath: fileAnalysis.filePath,
                      source: 'ast_analyzer',
                      description: `Exports "${exp.name}" (${exp.kind})`,
                    },
                  ],
                  confidence: 1,
                  sourceLocation: { filePath: fileAnalysis.filePath, line: exp.line },
                })
              );
            }
          }
        }

        for (const call of fileAnalysis.calls) {
          if (call.resolutionStatus !== 'resolved' || call.calleeSymbolId === null) {
            continue;
          }
          const callerNodeId = symbolNodeIdByAstId.get(call.callerSymbolId);
          const calleeNodeId = symbolNodeIdByAstId.get(call.calleeSymbolId);
          if (callerNodeId && calleeNodeId) {
            edgeRegistry.register(
              createGraphEdge({
                type: 'CALLS',
                sourceNodeId: callerNodeId,
                targetNodeId: calleeNodeId,
                evidence: [
                  {
                    sourcePath: fileAnalysis.filePath,
                    source: 'ast_analyzer',
                    description: `Statically resolved call to "${call.calleeName}"`,
                  },
                ],
                confidence: 0.9,
                sourceLocation: { filePath: fileAnalysis.filePath, line: call.line },
              })
            );
          }
        }
      }
    }

    const rawNodes = nodeRegistry.getAll();
    const rawEdges = edgeRegistry.getAll();

    // 6. Validate & Normalize
    const validation = validateProjectGraph(rawNodes, rawEdges);
    warnings.push(...validation.warnings);

    const normalized = normalizeGraphEntities({
      nodes: rawNodes,
      edges: validation.validEdges,
    });

    const adj = buildAdjacencyIndex(normalized.nodes, normalized.edges);
    const cycles = findCircularDependencies(normalized.nodes, normalized.edges);
    const connectivity = analyzeGraphConnectivity(
      normalized.nodes,
      normalized.edges,
      adj.outgoingById,
      adj.incomingById
    );

    let fileCount = 0;
    let directoryCount = 0;
    let symbolCount = 0;
    let packageCount = 0;
    let configurationCount = 0;

    for (const node of normalized.nodes) {
      switch (node.type) {
        case 'FILE':
          fileCount += 1;
          break;
        case 'DIRECTORY':
          directoryCount += 1;
          break;
        case 'SYMBOL':
          symbolCount += 1;
          break;
        case 'PACKAGE':
          packageCount += 1;
          break;
        case 'CONFIGURATION':
          configurationCount += 1;
          break;
        case 'WORKSPACE':
          break;
      }
    }

    const durationMs = Math.max(0, Math.round((performance.now() - startMs) * 100) / 100);
    const hasErrors = warnings.some((w) => w.severity === 'error');
    const isPartial =
      scanResult.status === 'partial' ||
      sourceAnalysisResult === undefined ||
      sourceAnalysisResult.status === 'partial' ||
      warnings.some((w) => w.severity === 'warning');

    const status = options.signal?.aborted
      ? 'cancelled'
      : hasErrors
        ? 'failed'
        : isPartial
          ? 'partial'
          : 'completed';

    const graph = ProjectGraphSchema.parse({
      graphVersion: PROJECT_GRAPH_VERSION,
      workspaceId,
      scanId: scanResult.scanId,
      createdAt,
      nodes: normalized.nodes,
      edges: normalized.edges,
      warnings,
      statistics: {
        nodeCount: normalized.nodes.length,
        edgeCount: normalized.edges.length,
        fileCount,
        directoryCount,
        symbolCount,
        packageCount,
        configurationCount,
        cycleCount: cycles.length,
        isolatedFileCount: connectivity.isolatedFileIds.length,
        durationMs,
      },
      status,
    });

    this.logger.info('Project graph built', {
      scanId: scanResult.scanId,
      status,
      nodeCount: graph.statistics.nodeCount,
      edgeCount: graph.statistics.edgeCount,
      cycleCount: graph.statistics.cycleCount,
      durationMs,
    });

    return graph;
  }
}

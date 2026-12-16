import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ProjectGraph } from '@aegus/contracts';
import {
  DeterministicTechnologyDetector,
  TypeScriptSourceCodeAnalyzer,
} from '@aegus/language-analyzers';
import { WorkspaceScanner } from '@aegus/project-scanner';
import { afterEach, describe, expect, it } from 'vitest';
import { topologicalSort } from '../algorithms/topological-sort.js';
import { DeterministicProjectGraphBuilder } from '../engine/graph-builder.js';
import { validateProjectGraph } from '../engine/graph-validator.js';
import { createGraphQuery } from '../query/graph-query.js';

describe('DeterministicProjectGraphBuilder & ProjectGraphQuery', () => {
  const tempDirs: string[] = [];

  async function makeProject(files: Record<string, string>): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-graph-'));
    tempDirs.push(dir);
    for (const [relPath, content] of Object.entries(files)) {
      const fullPath = path.join(dir, relPath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, 'utf8');
    }
    return dir;
  }

  async function buildFullGraph(roots: string[], signal?: AbortSignal): Promise<ProjectGraph> {
    const scanner = new WorkspaceScanner();
    const detector = new DeterministicTechnologyDetector();
    const analyzer = new TypeScriptSourceCodeAnalyzer();
    const builder = new DeterministicProjectGraphBuilder();

    const scanResult = await scanner.scan({ workspaceRoots: roots });
    const technologyResult = await detector.detect({ scanResult });
    const sourceAnalysisResult = await analyzer.analyze({ scanResult });
    const graph = await builder.build(
      { scanResult, technologyResult, sourceAnalysisResult },
      signal ? { signal } : undefined
    );
    await scanner.dispose();
    return graph;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('builds deterministic node/edge IDs and captures containment, imports, exports, symbols, calls, packages, and configs', async () => {
    const root = await makeProject({
      'package.json': JSON.stringify({ dependencies: { express: '^4.21.0' } }),
      'tsconfig.json': JSON.stringify({ compilerOptions: { strict: true } }),
      'src/util.ts': 'export function add(a: number, b: number): number { return a + b; }\n',
      'src/barrel.ts': 'export * from "./util";\n',
      'src/app.ts': [
        'import express from "express";',
        'import { add } from "./util";',
        'import { missing } from "./missing";',
        'export function main(): number { return helper(); }',
        'function helper(): number { return 1; }',
        'function unusedInternal(): void {}',
      ].join('\n'),
      'src/isolated.ts': 'export const standalone = 42;\n',
      'README.md': '# Docs\n',
    });

    const graph1 = await buildFullGraph([root]);
    const graph2 = await buildFullGraph([root]);

    expect(graph1.nodes.map((n) => n.id)).toEqual(graph2.nodes.map((n) => n.id));
    expect(graph1.edges.map((e) => e.id)).toEqual(graph2.edges.map((e) => e.id));
    expect(graph1.warnings.some((w) => w.code === 'UNRESOLVED_LOCAL_IMPORT')).toBe(true);

    const query = createGraphQuery(graph1);
    const appFile = query.findNodesByPath('src/app.ts').find((n) => n.type === 'FILE');
    const utilFile = query.findNodesByPath('src/util.ts').find((n) => n.type === 'FILE');
    const barrelFile = query.findNodesByPath('src/barrel.ts').find((n) => n.type === 'FILE');

    expect(appFile).toBeDefined();
    expect(utilFile).toBeDefined();
    expect(barrelFile).toBeDefined();

    // Dependencies & reverse dependencies
    const utilDeps = query.analyzeDependencies(utilFile?.id ?? '');
    expect(utilDeps?.reverseDependencies.some((n) => n.id === appFile?.id)).toBe(true);
    expect(utilDeps?.reverseDependencies.some((n) => n.id === barrelFile?.id)).toBe(true);

    const appDeps = query.analyzeDependencies(appFile?.id ?? '');
    expect(appDeps?.externalPackages.some((p) => p.id === 'pkg:javascript:express')).toBe(true);

    // Impact analysis
    const impact = query.analyzeImpact(utilFile?.id ?? '');
    expect(impact?.estimationDisclaimer).toBe('statically_estimated_not_runtime_guaranteed');
    expect(impact?.directDependents.some((d) => d.node.id === appFile?.id)).toBe(true);

    // Connectivity: isolated.ts vs README.md (outside analysis scope)
    const connectivity = query.analyzeConnectivity();
    expect(connectivity.isolatedFileIds).toContain('file:src/isolated.ts');
    expect(connectivity.outsideAnalysisScopeFileIds).toContain('file:README.md');
    expect(connectivity.unreferencedSymbolIds.some((id) => id.includes('unusedInternal'))).toBe(
      true
    );

    // Configuration nodes
    expect(query.findNodesByType('CONFIGURATION').some((c) => c.label === 'tsconfig')).toBe(true);
    // Resolved call edge
    expect(graph1.edges.some((e) => e.type === 'CALLS')).toBe(true);
  });

  it('detects circular dependencies via Tarjan SCC without duplicating cycles', async () => {
    const root = await makeProject({
      'src/a.ts': 'import { b } from "./b"; export const a = () => b;\n',
      'src/b.ts': 'import { c } from "./c"; export const b = () => c;\n',
      'src/c.ts': 'import { a } from "./a"; export const c = () => a;\n',
      'src/d.ts': 'export const d = 1;\n',
    });

    const graph = await buildFullGraph([root]);
    const query = createGraphQuery(graph);
    const cycles = query.findCycles();

    expect(cycles).toHaveLength(1);
    expect(cycles[0]?.filePaths).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
    expect(graph.statistics.cycleCount).toBe(1);

    const topo = topologicalSort(['a', 'b', 'c'], new Map([['a', ['b']], ['b', ['c']], ['c', ['a']]]));
    expect(topo.hasCycle).toBe(true);
  });

  it('validates invalid graph references, duplicate IDs, and disallowed self-loops', () => {
    const now = '2026-12-16T12:00:00.000Z';
    const validation = validateProjectGraph(
      [
        {
          id: 'file:a.ts',
          type: 'FILE',
          label: 'a.ts',
          workspaceId: 'ws:1',
          relativePath: 'a.ts',
          metadata: {},
          evidence: [{ sourcePath: 'a.ts', source: 'scanner', description: 'file' }],
          createdAt: now,
        },
        {
          id: 'file:a.ts',
          type: 'FILE',
          label: 'a.ts',
          workspaceId: 'ws:1',
          relativePath: 'a.ts',
          metadata: {},
          evidence: [{ sourcePath: 'a.ts', source: 'scanner', description: 'dup' }],
          createdAt: now,
        },
      ],
      [
        {
          id: 'edge:1',
          type: 'IMPORTS',
          sourceNodeId: 'file:a.ts',
          targetNodeId: 'file:missing.ts',
          evidence: [{ sourcePath: 'a.ts', source: 'ast_analyzer', description: 'bad target' }],
          confidence: 1,
        },
        {
          id: 'edge:2',
          type: 'IMPORTS',
          sourceNodeId: 'file:a.ts',
          targetNodeId: 'file:a.ts',
          evidence: [{ sourcePath: 'a.ts', source: 'ast_analyzer', description: 'self loop' }],
          confidence: 1,
        },
      ]
    );

    expect(validation.validEdges).toHaveLength(0);
    expect(validation.warnings.some((w) => w.code === 'DUPLICATE_NODE_ID')).toBe(true);
    expect(validation.warnings.some((w) => w.code === 'MISSING_TARGET_NODE')).toBe(true);
    expect(validation.warnings.some((w) => w.code === 'DISALLOWED_SELF_REFERENCE')).toBe(true);
  });

  it('supports multiple workspaces, empty projects, partial inputs, and cancellation', async () => {
    const emptyDir = await makeProject({});
    const emptyGraph = await buildFullGraph([emptyDir]);
    expect(emptyGraph.statistics.fileCount).toBe(0);
    expect(emptyGraph.status).toBe('completed');

    const root1 = await makeProject({ 'src/one.ts': 'export const one = 1;' });
    const root2 = await makeProject({ 'src/two.ts': 'export const two = 2;' });
    const multiGraph = await buildFullGraph([root1, root2]);
    expect(multiGraph.nodes.filter((n) => n.type === 'WORKSPACE')).toHaveLength(2);

    const controller = new AbortController();
    controller.abort();
    const cancelledGraph = await buildFullGraph([root1], controller.signal);
    expect(cancelledGraph.status).toBe('cancelled');
  });
});

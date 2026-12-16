import type {
  ScanResult,
  SourceAnalysisResult,
  TechnologyDetectionResult,
} from '@aegus/contracts';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  ThemeIcon: {
    Folder: { id: 'folder' },
    File: { id: 'file' },
  },
  Position: class {
    public constructor(
      public readonly line: number,
      public readonly character: number
    ) {}
  },
  Range: class {
    public constructor(
      public readonly start: unknown,
      public readonly end: unknown
    ) {}
  },
  TreeItem: class {
    public description?: string;
    public tooltip?: string;
    public resourceUri?: unknown;
    public iconPath?: unknown;
    public command?: unknown;
    public constructor(
      public readonly label: string,
      public readonly collapsibleState: number
    ) {}
  },
  EventEmitter: class {
    public readonly event = vi.fn();
    public fire = vi.fn();
    public dispose = vi.fn();
  },
  Uri: {
    file: (fsPath: string) => ({ fsPath }),
    joinPath: (base: { fsPath: string }, ...segments: string[]) => ({
      fsPath: [base.fsPath, ...segments].join('/'),
    }),
  },
}));

import {
  ArchitectureTreeDataProvider,
  buildArchitectureTree,
} from './architecture-tree.js';

function makeScanResult(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    scanId: 'scan-1',
    startedAt: '2026-12-16T10:00:00.000Z',
    completedAt: '2026-12-16T10:00:01.000Z',
    workspaceRoots: ['/workspace/app'],
    files: [
      {
        relativePath: 'package.json',
        name: 'package.json',
        extension: '.json',
        sizeBytes: 120,
        modifiedAt: '2026-12-16T10:00:00.000Z',
        sha256: 'a'.repeat(64),
        fileType: 'regular',
        status: 'analyzed',
      },
      {
        relativePath: 'src/nested/index.ts',
        name: 'index.ts',
        extension: '.ts',
        sizeBytes: 2048,
        modifiedAt: '2026-12-16T10:00:00.000Z',
        sha256: 'b'.repeat(64),
        fileType: 'regular',
        status: 'analyzed',
      },
    ],
    directories: [
      { relativePath: 'empty-dir', name: 'empty-dir', depth: 1 },
      { relativePath: 'src', name: 'src', depth: 1 },
      { relativePath: 'src/nested', name: 'nested', depth: 2 },
    ],
    statistics: {
      filesDiscovered: 2,
      filesAnalyzed: 2,
      filesSkipped: 0,
      filesExcluded: 1,
      directoriesDiscovered: 3,
      bytesAnalyzed: 2168,
      durationMs: 12,
    },
    warnings: [],
    status: 'completed',
    ...overrides,
  };
}

describe('ArchitectureTreeDataProvider', () => {
  it('renders summary, workspace root, nested directories, empty directories, and sorts folders before files', () => {
    const provider = new ArchitectureTreeDataProvider();
    const detectionResult: TechnologyDetectionResult = {
      workspaceId: '/workspace/app',
      scanId: 'scan-1',
      detectedAt: '2026-12-16T10:00:02.000Z',
      languages: [
        {
          technologyId: 'typescript',
          displayName: 'TypeScript',
          category: 'language',
          ecosystem: 'javascript',
          confidence: 0.9,
          evidence: [
            {
              sourcePath: 'src/nested/index.ts',
              evidenceType: 'file_extension',
              description: 'ts',
              observedValue: '.ts',
            },
          ],
          detectionMethod: 'deterministic_extension',
          languageKind: 'programming',
          fileCount: 1,
          totalBytes: 2048,
          isPrimary: true,
        },
      ],
      frameworks: [],
      libraries: [],
      packageManagers: [],
      buildTools: [],
      configurations: [],
      warnings: [],
      status: 'completed',
    };

    provider.update({
      workspaceFolders: [
        { name: 'app', uri: { fsPath: '/workspace/app' } } as unknown as Parameters<
          typeof buildArchitectureTree
        >[0]['workspaceFolders'][number],
      ],
      scanResult: makeScanResult(),
      detectionResult,
    });

    const roots = provider.getChildren();
    expect(roots).toHaveLength(2);
    expect(roots[0]?.kind).toBe('summary_root');
    expect(roots[1]?.kind).toBe('workspace_root');
    expect(roots[1]?.label).toBe('app');

    // Summary items include project, dirs, files, languages, frameworks, entrypoints
    const summaryItems = provider.getChildren(roots[0]);
    expect(summaryItems.find((s) => s.label === 'Languages')?.description).toContain('TypeScript');
    expect(summaryItems.find((s) => s.label === 'Entry Points')?.description).toContain('Unverified');

    // Folders sorted before files: empty-dir, src, then package.json
    const rootChildren = provider.getChildren(roots[1]);
    expect(rootChildren.map((c) => `${c.kind}:${c.label}`)).toEqual([
      'directory:empty-dir',
      'directory:src',
      'file:package.json',
    ]);
    expect(rootChildren[0]?.description).toBe('empty');

    // Nested directory & file opening command
    const srcChildren = provider.getChildren(rootChildren[1]);
    expect(srcChildren.map((c) => c.label)).toEqual(['nested']);
    const nestedFiles = provider.getChildren(srcChildren[0]);
    const firstNested = nestedFiles[0];
    expect(firstNested?.label).toBe('index.ts');

    if (firstNested) {
      const treeItem = provider.getTreeItem(firstNested);
      expect(treeItem.command).toEqual({
        command: 'vscode.open',
        title: 'Open File',
        arguments: [{ fsPath: '/workspace/app/src/nested/index.ts' }],
      });
    }

    provider.dispose();
  });

  it('supports multiple workspace roots, failed scans, missing workspaces, and stale results', () => {
    // Missing workspace
    const noWs = buildArchitectureTree({ workspaceFolders: [], scanResult: undefined });
    expect(noWs[0]?.label).toBe('No workspace folder open');

    // Failed scan
    const failed = buildArchitectureTree({
      workspaceFolders: [
        { name: 'app', uri: { fsPath: '/workspace/app' } } as unknown as Parameters<
          typeof buildArchitectureTree
        >[0]['workspaceFolders'][number],
      ],
      scanResult: makeScanResult({
        status: 'failed',
        warnings: [
          {
            code: 'WORKSPACE_ROOT_NOT_FOUND',
            message: 'Missing root',
            path: '/workspace/app',
            severity: 'error',
          },
        ],
      }),
    });
    expect(failed[0]?.label).toBe('Workspace scan failed');

    // Multiple workspaces + stale flag
    const multi = buildArchitectureTree({
      workspaceFolders: [
        { name: 'client', uri: { fsPath: '/ws/client' } } as unknown as Parameters<
          typeof buildArchitectureTree
        >[0]['workspaceFolders'][number],
        { name: 'server', uri: { fsPath: '/ws/server' } } as unknown as Parameters<
          typeof buildArchitectureTree
        >[0]['workspaceFolders'][number],
      ],
      scanResult: makeScanResult({
        workspaceRoots: ['/ws/client', '/ws/server'],
        directories: [{ relativePath: 'client/src', name: 'src', depth: 1 }],
        files: [
          {
            relativePath: 'client/src/App.tsx',
            name: 'App.tsx',
            extension: '.tsx',
            sizeBytes: 100,
            modifiedAt: '2026-12-16T10:00:00.000Z',
            sha256: 'c'.repeat(64),
            fileType: 'regular',
            status: 'analyzed',
          },
          {
            relativePath: 'server/index.ts',
            name: 'index.ts',
            extension: '.ts',
            sizeBytes: 50,
            modifiedAt: '2026-12-16T10:00:00.000Z',
            sha256: 'd'.repeat(64),
            fileType: 'regular',
            status: 'analyzed',
          },
        ],
      }),
      isStale: true,
    });

    expect(multi[0]?.description).toContain('Stale');
    expect(multi).toHaveLength(3);
    expect(multi[1]?.label).toBe('client');
    expect(multi[2]?.label).toBe('server');
  });

  it('integrates SourceAnalysisResult symbols under files with jump-to-line commands', () => {
    const provider = new ArchitectureTreeDataProvider();
    const sourceAnalysisResult: SourceAnalysisResult = {
      workspaceId: '/workspace/app',
      scanId: 'scan-1',
      analyzedAt: '2026-12-16T10:00:03.000Z',
      analyzedFiles: [
        {
          filePath: 'src/nested/index.ts',
          language: 'typescript',
          status: 'analyzed',
          symbols: [
            {
              id: 'src/nested/index.ts#bootstrap:function:4',
              name: 'bootstrap',
              kind: 'function',
              filePath: 'src/nested/index.ts',
              startLine: 4,
              endLine: 8,
              exported: true,
              parentSymbolId: null,
              modifiers: ['export'],
              signature: 'bootstrap(): void',
            },
          ],
          imports: [
            {
              id: 'imp-1',
              sourcePath: 'src/nested/index.ts',
              specifier: './missing',
              kind: 'named',
              importedNames: ['x'],
              isTypeOnly: false,
              line: 1,
              resolutionStatus: 'unresolved_local',
              resolvedPath: null,
            },
          ],
          exports: [],
          calls: [],
          jsxUsed: false,
          hookCalls: [],
          parseErrors: [],
        },
      ],
      skippedFiles: [],
      unsupportedFiles: ['package.json'],
      warnings: [],
      statistics: {
        filesConsidered: 2,
        filesAnalyzed: 1,
        filesSkipped: 0,
        filesUnsupported: 1,
        filesFailed: 0,
        totalSymbols: 1,
        totalImports: 1,
        totalExports: 0,
        totalCalls: 0,
        durationMs: 4,
      },
      status: 'completed',
    };

    provider.update({
      workspaceFolders: [
        { name: 'app', uri: { fsPath: '/workspace/app' } } as unknown as Parameters<
          typeof buildArchitectureTree
        >[0]['workspaceFolders'][number],
      ],
      scanResult: makeScanResult(),
      sourceAnalysisResult,
    });

    const roots = provider.getChildren();
    const summaryItems = provider.getChildren(roots[0]);
    expect(summaryItems.find((s) => s.label === 'Source Intelligence')?.description).toContain(
      '1 AST analyzed, 1 symbols, 1 unresolved local imports'
    );

    const rootChildren = provider.getChildren(roots[1]);
    const srcNode = rootChildren.find((c) => c.label === 'src');
    const nestedNode = provider.getChildren(srcNode).find((c) => c.label === 'nested');
    const indexFile = provider.getChildren(nestedNode).find((c) => c.label === 'index.ts');
    const symbolNodes = provider.getChildren(indexFile);

    expect(symbolNodes).toHaveLength(1);
    expect(symbolNodes[0]?.label).toBe('bootstrap (function)');
    if (symbolNodes[0]) {
      const symItem = provider.getTreeItem(symbolNodes[0]);
      expect(symItem.command).toMatchObject({
        command: 'vscode.open',
        title: 'Open Symbol',
      });
    }
    provider.dispose();
  });
});

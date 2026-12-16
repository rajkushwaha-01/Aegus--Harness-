import { describe, expect, it } from 'vitest';
import {
  ApplicationErrorSchema,
  GraphEdgeSchema,
  GraphNodeSchema,
  ProjectGraphSchema,
  ProjectSchema,
  ProjectSnapshotSchema,
  ScanInputSchema,
  ScanResultSchema,
  SourceAnalysisResultSchema,
  TechnologyDetectionResultSchema,
} from './index.js';

describe('@aegus/contracts', () => {
  describe('ProjectSchema', () => {
    it('accepts a valid project', () => {
      const result = ProjectSchema.safeParse({
        id: 'proj-1',
        name: 'aegus',
        rootUri: 'file:///workspace/aegus',
        createdAt: '2026-12-15T12:00:00.000Z',
        updatedAt: '2026-12-15T12:00:00.000Z',
        latestSnapshotId: 'snap-1',
        schemaVersion: '1.0.0',
      });

      expect(result.success).toBe(true);
    });

    it('rejects a project with invalid date or missing required fields', () => {
      const invalidDate = ProjectSchema.safeParse({
        id: 'proj-1',
        name: 'aegus',
        rootUri: 'file:///workspace/aegus',
        createdAt: 'not-a-date',
        updatedAt: '2026-12-15T12:00:00.000Z',
        latestSnapshotId: null,
        schemaVersion: '1.0.0',
      });
      expect(invalidDate.success).toBe(false);

      const emptyId = ProjectSchema.safeParse({
        id: '',
        name: 'aegus',
        rootUri: 'file:///workspace/aegus',
        createdAt: '2026-12-15T12:00:00.000Z',
        updatedAt: '2026-12-15T12:00:00.000Z',
        latestSnapshotId: null,
        schemaVersion: '1.0.0',
      });
      expect(emptyId.success).toBe(false);
    });
  });

  describe('ProjectSnapshotSchema', () => {
    it('accepts a valid snapshot and rejects invalid status', () => {
      const valid = ProjectSnapshotSchema.safeParse({
        id: 'snap-1',
        projectId: 'proj-1',
        createdAt: '2026-12-15T12:00:00.000Z',
        scannerVersion: '0.1.0',
        rootHash: 'sha256:abc123',
        graphVersion: '1.0.0',
        status: 'completed',
      });
      expect(valid.success).toBe(true);

      const invalid = ProjectSnapshotSchema.safeParse({
        id: 'snap-1',
        projectId: 'proj-1',
        createdAt: '2026-12-15T12:00:00.000Z',
        scannerVersion: '0.1.0',
        rootHash: 'sha256:abc123',
        graphVersion: '1.0.0',
        status: 'unknown_status',
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe('GraphNodeSchema', () => {
    it('accepts a valid graph node and rejects invalid node type', () => {
      const valid = GraphNodeSchema.safeParse({
        id: 'node-1',
        type: 'file',
        name: 'index.ts',
        path: 'src/index.ts',
        metadata: { extension: '.ts', sizeBytes: 120 },
      });
      expect(valid.success).toBe(true);

      const invalidType = GraphNodeSchema.safeParse({
        id: 'node-1',
        type: 'invalid_node_type',
        name: 'index.ts',
        path: 'src/index.ts',
        metadata: {},
      });
      expect(invalidType.success).toBe(false);
    });
  });

  describe('GraphEdgeSchema', () => {
    it('accepts a valid graph edge and rejects invalid edge type or provenance', () => {
      const valid = GraphEdgeSchema.safeParse({
        id: 'edge-1',
        source: 'node-1',
        target: 'node-2',
        type: 'imports',
        provenance: 'ast',
      });
      expect(valid.success).toBe(true);

      const invalidType = GraphEdgeSchema.safeParse({
        id: 'edge-1',
        source: 'node-1',
        target: 'node-2',
        type: 'calls',
        provenance: 'ast',
      });
      expect(invalidType.success).toBe(false);

      const invalidProvenance = GraphEdgeSchema.safeParse({
        id: 'edge-1',
        source: 'node-1',
        target: 'node-2',
        type: 'imports',
        provenance: 'llm_guess',
      });
      expect(invalidProvenance.success).toBe(false);
    });
  });

  describe('ApplicationErrorSchema', () => {
    it('validates structured application errors', () => {
      const valid = ApplicationErrorSchema.safeParse({
        code: 'INIT_FAILED',
        message: 'Failed to initialize Aegus application',
        details: { phase: 'startup' },
        recoverable: false,
      });
      expect(valid.success).toBe(true);

      const invalid = ApplicationErrorSchema.safeParse({
        code: '',
        message: 'Missing code',
        recoverable: 'yes',
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe('Scanner schemas', () => {
    it('validates ScanInput and rejects empty workspaceRoots', () => {
      const valid = ScanInputSchema.safeParse({
        workspaceRoots: ['/workspace/aegus'],
        maxFiles: 1000,
        maxDepth: 10,
        concurrency: 8,
      });
      expect(valid.success).toBe(true);

      const invalid = ScanInputSchema.safeParse({
        workspaceRoots: [],
      });
      expect(invalid.success).toBe(false);
    });

    it('validates ScanResult with analyzed and skipped files', () => {
      const valid = ScanResultSchema.safeParse({
        scanId: 'scan-1',
        startedAt: '2026-12-15T12:00:00.000Z',
        completedAt: '2026-12-15T12:00:01.000Z',
        workspaceRoots: ['/workspace/aegus'],
        files: [
          {
            relativePath: 'src/index.ts',
            name: 'index.ts',
            extension: '.ts',
            sizeBytes: 42,
            modifiedAt: '2026-12-15T12:00:00.000Z',
            sha256: 'a'.repeat(64),
            fileType: 'regular',
            status: 'analyzed',
          },
          {
            relativePath: 'large.bin',
            name: 'large.bin',
            extension: '.bin',
            sizeBytes: 10_000_000,
            modifiedAt: '2026-12-15T12:00:00.000Z',
            sha256: null,
            fileType: 'oversized',
            status: 'skipped',
          },
        ],
        directories: [{ relativePath: 'src', name: 'src', depth: 1 }],
        statistics: {
          filesDiscovered: 2,
          filesAnalyzed: 1,
          filesSkipped: 1,
          filesExcluded: 0,
          directoriesDiscovered: 1,
          bytesAnalyzed: 42,
          durationMs: 12,
        },
        warnings: [],
        status: 'completed',
      });
      expect(valid.success).toBe(true);
    });
  });

  describe('TechnologyDetectionResultSchema', () => {
    it('validates confidence bounds and requires non-empty evidence', () => {
      const valid = TechnologyDetectionResultSchema.safeParse({
        workspaceId: 'ws-1',
        scanId: 'scan-1',
        detectedAt: '2026-12-15T12:00:00.000Z',
        languages: [
          {
            technologyId: 'typescript',
            displayName: 'TypeScript',
            category: 'language',
            ecosystem: 'javascript',
            confidence: 0.9,
            evidence: [
              {
                sourcePath: 'src/index.ts',
                evidenceType: 'file_extension',
                description: 'Detected .ts source files',
                observedValue: '.ts (3 files)',
              },
            ],
            detectionMethod: 'deterministic_extension',
            languageKind: 'programming',
            fileCount: 3,
            totalBytes: 512,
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
      });
      expect(valid.success).toBe(true);

      const invalidConfidence = TechnologyDetectionResultSchema.safeParse({
        workspaceId: 'ws-1',
        scanId: 'scan-1',
        detectedAt: '2026-12-15T12:00:00.000Z',
        languages: [
          {
            technologyId: 'typescript',
            displayName: 'TypeScript',
            category: 'language',
            ecosystem: 'javascript',
            confidence: 1.5,
            evidence: [],
            detectionMethod: 'deterministic_extension',
            languageKind: 'programming',
            fileCount: 1,
            totalBytes: 10,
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
      });
      expect(invalidConfidence.success).toBe(false);
    });
  });

  describe('SourceAnalysisResultSchema', () => {
    it('validates SourceAnalysisResult with symbols, imports, exports, and calls', () => {
      const valid = SourceAnalysisResultSchema.safeParse({
        workspaceId: 'ws-1',
        scanId: 'scan-1',
        analyzedAt: '2026-12-15T12:00:00.000Z',
        analyzedFiles: [
          {
            filePath: 'src/index.ts',
            language: 'typescript',
            status: 'analyzed',
            symbols: [
              {
                id: 'src/index.ts#greet:function:1',
                name: 'greet',
                kind: 'function',
                filePath: 'src/index.ts',
                startLine: 1,
                endLine: 3,
                exported: true,
                parentSymbolId: null,
                modifiers: ['export'],
                signature: 'greet(name: string): string',
              },
            ],
            imports: [],
            exports: [
              {
                id: 'src/index.ts#export:greet:1',
                sourcePath: 'src/index.ts',
                name: 'greet',
                kind: 'named',
                localName: 'greet',
                reexportSpecifier: null,
                isTypeOnly: false,
                line: 1,
              },
            ],
            calls: [],
            jsxUsed: false,
            hookCalls: [],
            parseErrors: [],
          },
        ],
        skippedFiles: [],
        unsupportedFiles: ['README.md'],
        warnings: [],
        statistics: {
          filesConsidered: 2,
          filesAnalyzed: 1,
          filesSkipped: 0,
          filesUnsupported: 1,
          filesFailed: 0,
          totalSymbols: 1,
          totalImports: 0,
          totalExports: 1,
          totalCalls: 0,
          durationMs: 5,
        },
        status: 'completed',
      });
      expect(valid.success).toBe(true);
    });
  });

  describe('ProjectGraphSchema', () => {
    it('validates a deterministic ProjectGraph with nodes, edges, and statistics', () => {
      const valid = ProjectGraphSchema.safeParse({
        graphVersion: '1.0.0',
        workspaceId: 'ws-1',
        scanId: 'scan-1',
        createdAt: '2026-12-16T12:00:00.000Z',
        nodes: [
          {
            id: 'node:workspace:0',
            type: 'WORKSPACE',
            label: 'app',
            workspaceId: 'ws-1',
            relativePath: '.',
            metadata: {},
            evidence: [{ sourcePath: '.', source: 'scanner', description: 'Workspace root' }],
            createdAt: '2026-12-16T12:00:00.000Z',
          },
        ],
        edges: [],
        warnings: [],
        statistics: {
          nodeCount: 1,
          edgeCount: 0,
          fileCount: 0,
          directoryCount: 0,
          symbolCount: 0,
          packageCount: 0,
          configurationCount: 0,
          cycleCount: 0,
          isolatedFileCount: 0,
          durationMs: 2,
        },
        status: 'completed',
      });
      expect(valid.success).toBe(true);
    });
  });
});

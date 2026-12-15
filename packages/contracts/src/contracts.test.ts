import { describe, expect, it } from 'vitest';
import {
  ApplicationErrorSchema,
  GraphEdgeSchema,
  GraphNodeSchema,
  ProjectSchema,
  ProjectSnapshotSchema,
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
});

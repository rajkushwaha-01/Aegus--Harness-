import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { discoverWorkspaceRoots } from '../discovery/workspace-discovery.js';
import { ScannerError } from '../utils/error-utils.js';
import { WorkspaceScanner } from './workspace-scanner.js';

const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('WorkspaceDiscovery', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-disc-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('validates single and multiple workspace roots and rejects missing or file roots', async () => {
    const dirA = await makeTempDir();
    const dirB = await makeTempDir();
    const filePath = path.join(dirA, 'not-a-dir.txt');
    await fs.writeFile(filePath, 'hello', 'utf8');

    const roots = await discoverWorkspaceRoots([dirA, dirB, dirA]);
    expect(roots).toHaveLength(2);

    await expect(discoverWorkspaceRoots([path.join(dirA, 'missing')])).rejects.toThrow(ScannerError);
    await expect(discoverWorkspaceRoots([filePath])).rejects.toThrow(ScannerError);
    await expect(discoverWorkspaceRoots(['   '])).rejects.toThrow(ScannerError);
  });
});

describe('WorkspaceScanner', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-scan-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('scans nested/empty/hidden files deterministically and respects depth & file limits', async () => {
    const root = await makeTempDir();
    await fs.mkdir(path.join(root, 'src', 'nested', 'deep'), { recursive: true });
    await fs.mkdir(path.join(root, 'empty-dir'), { recursive: true });
    await fs.mkdir(path.join(root, 'node_modules', 'pkg'), { recursive: true });
    await fs.writeFile(path.join(root, '.hidden'), 'hidden', 'utf8');
    await fs.writeFile(path.join(root, 'src', 'a.ts'), 'export const a = 1;', 'utf8');
    await fs.writeFile(path.join(root, 'src', 'nested', 'b.ts'), 'export const b = 2;', 'utf8');
    await fs.writeFile(path.join(root, 'src', 'nested', 'deep', 'c.ts'), 'export const c = 3;', 'utf8');
    await fs.writeFile(path.join(root, 'node_modules', 'pkg', 'index.js'), 'module.exports = {};', 'utf8');

    const scanner = new WorkspaceScanner();
    const res1 = await scanner.scan({ workspaceRoots: [root] });
    const res2 = await scanner.scan({ workspaceRoots: [root] });

    expect(res1.status).toBe('completed');
    expect(res1.files.map((f) => f.relativePath)).toEqual([
      '.hidden',
      'src/a.ts',
      'src/nested/b.ts',
      'src/nested/deep/c.ts',
    ]);
    expect(res1.files.map((f) => f.sha256)).toEqual(res2.files.map((f) => f.sha256));
    expect(res1.directories.some((d) => d.relativePath === 'empty-dir')).toBe(true);

    // Depth limit
    const depthLimited = await scanner.scan({ workspaceRoots: [root], maxDepth: 1 });
    expect(depthLimited.files.map((f) => f.relativePath)).toEqual(['.hidden', 'src/a.ts']);

    // Max files limit -> partial status
    const fileLimited = await scanner.scan({ workspaceRoots: [root], maxFiles: 2 });
    expect(fileLimited.status).toBe('partial');
    expect(fileLimited.files).toHaveLength(2);
    expect(fileLimited.warnings.some((w) => w.code === 'MAX_FILES_REACHED')).toBe(true);

    await scanner.dispose();
  });

  it('supports multiple workspace roots, concurrent scan isolation, and cancellation', async () => {
    const root1 = await makeTempDir();
    const root2 = await makeTempDir();
    await fs.writeFile(path.join(root1, 'index.ts'), 'export const one = 1;', 'utf8');
    await fs.writeFile(path.join(root2, 'index.ts'), 'export const two = 2;', 'utf8');

    const scanner = new WorkspaceScanner();
    const [multi, single1, single2] = await Promise.all([
      scanner.scan({ workspaceRoots: [root1, root2] }),
      scanner.scan({ workspaceRoots: [root1] }),
      scanner.scan({ workspaceRoots: [root2] }),
    ]);

    expect(multi.status).toBe('completed');
    expect(multi.files).toHaveLength(2);
    expect(single1.files).toHaveLength(1);
    expect(single2.files).toHaveLength(1);

    // Pre-aborted cancellation
    const controller = new AbortController();
    controller.abort();
    const cancelled = await scanner.scan({ workspaceRoots: [root1] }, { signal: controller.signal });
    expect(cancelled.status).toBe('cancelled');
    expect(scanner.getStatus(cancelled.scanId)?.state).toBe('cancelled');

    // Failed scan on missing root
    const failed = await scanner.scan({ workspaceRoots: [path.join(root1, 'does-not-exist')] });
    expect(failed.status).toBe('failed');
    expect(failed.warnings[0]?.code).toBe('WORKSPACE_ROOT_NOT_FOUND');

    await scanner.dispose();
  });

  it('skips symlinks without following them when symlinks are supported', async () => {
    const root = await makeTempDir();
    const target = path.join(root, 'target.txt');
    const link = path.join(root, 'link.txt');
    await fs.writeFile(target, 'real', 'utf8');

    let symlinkCreated = false;
    try {
      await fs.symlink(target, link, 'file');
      symlinkCreated = true;
    } catch {
      // Windows without Developer Mode / admin privileges may reject symlinks
    }

    if (symlinkCreated) {
      const scanner = new WorkspaceScanner();
      const res = await scanner.scan({ workspaceRoots: [root] });
      expect(res.files.map((f) => f.relativePath)).toEqual(['target.txt']);
      expect(res.warnings.some((w) => w.code === 'SYMLINK_SKIPPED')).toBe(true);
      await scanner.dispose();
    }
  });

  it('scans react-vite, node-express, and mern fixtures accurately', async () => {
    const scanner = new WorkspaceScanner();

    const reactVite = await scanner.scan({
      workspaceRoots: [path.join(REPO_ROOT, 'fixtures', 'react-vite')],
    });
    expect(reactVite.status).toBe('completed');
    expect(reactVite.files.some((f) => f.relativePath === '.env.local')).toBe(false);
    expect(reactVite.files.some((f) => f.relativePath === 'src/App.tsx')).toBe(true);

    const nodeExpress = await scanner.scan({
      workspaceRoots: [path.join(REPO_ROOT, 'fixtures', 'node-express')],
    });
    expect(nodeExpress.status).toBe('completed');
    expect(nodeExpress.files.some((f) => f.relativePath === '.env')).toBe(false);
    expect(nodeExpress.files.some((f) => f.relativePath === 'src/server.ts')).toBe(true);

    const mern = await scanner.scan({
      workspaceRoots: [path.join(REPO_ROOT, 'fixtures', 'mern')],
    });
    expect(mern.status).toBe('completed');
    expect(mern.files.some((f) => f.relativePath === 'server/keep.tmp')).toBe(true);
    expect(mern.files.some((f) => f.relativePath === 'server/scratch.tmp')).toBe(false);

    await scanner.dispose();
  });

  it('handles a 500-file synthetic repository with bounded concurrency', async () => {
    const root = await makeTempDir();
    const dirs = Array.from({ length: 10 }, (_, d) => path.join(root, `mod-${String(d)}`));
    await Promise.all(dirs.map((d) => fs.mkdir(d, { recursive: true })));

    const writes: Promise<void>[] = [];
    for (let i = 0; i < 500; i += 1) {
      const dir = dirs[i % 10] ?? root;
      writes.push(fs.writeFile(path.join(dir, `file-${String(i)}.ts`), `export const v = ${String(i)};`, 'utf8'));
    }
    await Promise.all(writes);

    const scanner = new WorkspaceScanner();
    const result = await scanner.scan({ workspaceRoots: [root], concurrency: 8 });

    expect(result.status).toBe('completed');
    expect(result.statistics.filesDiscovered).toBe(500);
    expect(result.statistics.filesAnalyzed).toBe(500);
    expect(result.statistics.durationMs).toBeGreaterThanOrEqual(0);
    await scanner.dispose();
  });
});

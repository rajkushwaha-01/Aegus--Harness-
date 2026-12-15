import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { IgnoreEngine, parseGitignoreContent } from '../filtering/ignore-engine.js';
import { isPathInsideRoot, normalizeToPosix } from '../utils/path-utils.js';
import { WorkspaceScanner } from './workspace-scanner.js';

describe('Phase 2.1 Audit: Filesystem Safety, Vectors, Ignore, Cancellation & Concurrency', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-audit-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('rejects path traversal outside root while allowing ..-prefixed filenames inside root', () => {
    const root = path.resolve('C:/workspace/project');
    expect(isPathInsideRoot(root, path.join(root, '..hidden-file.txt'))).toBe(true);
    expect(isPathInsideRoot(root, path.join(root, 'src', 'index.ts'))).toBe(true);
    expect(isPathInsideRoot(root, path.resolve(root, '..', 'outside.txt'))).toBe(false);
    expect(normalizeToPosix('src\\nested\\file.ts')).toBe('src/nested/file.ts');
  });

  it('matches known NIST SHA-256 test vectors and streams multi-chunk files', async () => {
    const root = await makeTempDir();
    await fs.writeFile(path.join(root, 'abc.txt'), 'abc', 'utf8');
    await fs.writeFile(path.join(root, 'empty.txt'), '', 'utf8');
    // 256 KiB file (4x 64 KiB stream chunks)
    await fs.writeFile(path.join(root, 'chunked.bin'), Buffer.alloc(256 * 1024, 0x41));

    const scanner = new WorkspaceScanner();
    const res = await scanner.scan({ workspaceRoots: [root] });

    const abc = res.files.find((f) => f.relativePath === 'abc.txt');
    const empty = res.files.find((f) => f.relativePath === 'empty.txt');
    const chunked = res.files.find((f) => f.relativePath === 'chunked.bin');

    expect(abc?.sha256).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(empty?.sha256).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(chunked?.status).toBe('analyzed');
    expect(chunked?.sizeBytes).toBe(256 * 1024);
    expect(chunked?.sha256).toMatch(/^[a-f0-9]{64}$/);

    await scanner.dispose();
  });

  it('handles anchored .gitignore patterns and user include filters accurately', () => {
    const engine = new IgnoreEngine({ include: ['src/**/*.ts'] });
    const rootScope = {
      baseDir: '',
      rules: parseGitignoreContent('/root-only.ts\n'),
    };

    expect(engine.evaluate('root-only.ts', 'root-only.ts', false, [rootScope]).ignored).toBe(true);
    expect(engine.evaluate('src/root-only.ts', 'root-only.ts', false, [rootScope]).ignored).toBe(false);
    expect(engine.evaluate('README.md', 'README.md', false, [rootScope]).ignored).toBe(true);
  });

  it('stops starting new tasks when cancelled mid-scan', async () => {
    const root = await makeTempDir();
    for (let i = 0; i < 40; i += 1) {
      await fs.writeFile(path.join(root, `f-${String(i)}.txt`), `content-${String(i)}`, 'utf8');
    }

    const scanner = new WorkspaceScanner();
    let cancelled = false;
    let analyzedAtCancel = 0;

    const scanPromise = scanner.scan(
      { workspaceRoots: [root], concurrency: 2 },
      {
        onProgress: (info) => {
          if (!cancelled && info.phase === 'analyzing' && info.filesAnalyzed >= 3) {
            cancelled = true;
            analyzedAtCancel = info.filesAnalyzed;
            void scanner.cancel(info.scanId);
          }
        },
      }
    );

    const res = await scanPromise;
    expect(res.status).toBe('cancelled');
    expect(res.statistics.filesAnalyzed).toBeLessThan(40);
    expect(res.statistics.filesAnalyzed).toBeGreaterThanOrEqual(analyzedAtCancel);
    await scanner.dispose();
  });
});

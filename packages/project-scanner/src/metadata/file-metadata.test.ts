import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectFileMetadata } from './file-metadata.js';

describe('collectFileMetadata', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-meta-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('collects accurate metadata and stable SHA-256 for regular and empty files', async () => {
    const dir = await makeTempDir();
    const regularPath = path.join(dir, 'sample.TS');
    const emptyPath = path.join(dir, 'empty.txt');

    await fs.writeFile(regularPath, 'hello aegus', 'utf8');
    await fs.writeFile(emptyPath, '', 'utf8');

    const expectedHash = createHash('sha256').update('hello aegus').digest('hex');
    const emptyHash = createHash('sha256').update('').digest('hex');

    const regularRes = await collectFileMetadata(
      {
        absolutePath: regularPath,
        rootRelativePath: 'sample.TS',
        scopedRelativePath: 'sample.TS',
        name: 'sample.TS',
        depth: 1,
      },
      1024 * 1024
    );

    expect(regularRes.file.status).toBe('analyzed');
    expect(regularRes.file.fileType).toBe('regular');
    expect(regularRes.file.extension).toBe('.ts');
    expect(regularRes.file.sizeBytes).toBe(11);
    expect(regularRes.file.sha256).toBe(expectedHash);

    const emptyRes = await collectFileMetadata(
      {
        absolutePath: emptyPath,
        rootRelativePath: 'empty.txt',
        scopedRelativePath: 'empty.txt',
        name: 'empty.txt',
        depth: 1,
      },
      1024 * 1024
    );

    expect(emptyRes.file.status).toBe('analyzed');
    expect(emptyRes.file.fileType).toBe('empty');
    expect(emptyRes.file.sizeBytes).toBe(0);
    expect(emptyRes.file.sha256).toBe(emptyHash);
  });

  it('skips oversized files without hashing', async () => {
    const dir = await makeTempDir();
    const largePath = path.join(dir, 'large.bin');
    await fs.writeFile(largePath, Buffer.alloc(200, 1));

    const res = await collectFileMetadata(
      {
        absolutePath: largePath,
        rootRelativePath: 'large.bin',
        scopedRelativePath: 'large.bin',
        name: 'large.bin',
        depth: 1,
      },
      100
    );

    expect(res.file.status).toBe('skipped');
    expect(res.file.fileType).toBe('oversized');
    expect(res.file.sha256).toBeNull();
    expect(res.warning?.code).toBe('FILE_OVERSIZED');
  });

  it('detects files changing during hashing and handles missing files gracefully', async () => {
    const dir = await makeTempDir();
    const changingPath = path.join(dir, 'changing.txt');
    await fs.writeFile(changingPath, 'initial-content', 'utf8');

    const origLstat = fs.lstat.bind(fs);
    let callCount = 0;
    vi.spyOn(fs, 'lstat').mockImplementation(async (p) => {
      const stat = await origLstat(p);
      callCount += 1;
      if (callCount === 2) {
        Object.defineProperty(stat, 'size', { value: stat.size + 5 });
        return stat;
      }
      return stat;
    });

    const changedRes = await collectFileMetadata(
      {
        absolutePath: changingPath,
        rootRelativePath: 'changing.txt',
        scopedRelativePath: 'changing.txt',
        name: 'changing.txt',
        depth: 1,
      },
      1024 * 1024
    );

    expect(changedRes.file.status).toBe('failed');
    expect(changedRes.file.sha256).toBeNull();
    expect(changedRes.warning?.code).toBe('FILE_CHANGED_DURING_SCAN');

    vi.restoreAllMocks();

    const missingRes = await collectFileMetadata(
      {
        absolutePath: path.join(dir, 'missing.txt'),
        rootRelativePath: 'missing.txt',
        scopedRelativePath: 'missing.txt',
        name: 'missing.txt',
        depth: 1,
      },
      1024 * 1024
    );

    expect(missingRes.file.status).toBe('failed');
    expect(missingRes.file.fileType).toBe('unreadable');
    expect(missingRes.warning?.code).toBe('FILE_READ_FAILED');
  });
});

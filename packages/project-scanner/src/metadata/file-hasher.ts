import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';

export interface FileHashResult {
  readonly status: 'ok' | 'changed';
  readonly sha256: string | null;
  readonly bytesRead: number;
}

/**
 * Streams a file in chunks to compute its SHA-256 hash without loading it into memory.
 * Detects if the file size or modification time changed while streaming.
 */
export async function hashFileSha256(
  filePath: string,
  expectedSizeBytes: number,
  expectedMtimeMs: number,
  signal?: AbortSignal
): Promise<FileHashResult> {
  if (signal?.aborted) {
    throw new Error('Scan cancelled');
  }

  const sha256 = await new Promise<string>((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath, { highWaterMark: 64 * 1024 });

    const onAbort = (): void => {
      stream.destroy(new Error('Scan cancelled'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    stream.on('data', (chunk: string | Buffer) => {
      hash.update(chunk);
    });

    stream.on('error', (err: Error) => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      reject(err);
    });

    stream.on('end', () => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      resolve(hash.digest('hex'));
    });
  });

  const postStat = await fs.lstat(filePath);
  if (postStat.size !== expectedSizeBytes || postStat.mtimeMs !== expectedMtimeMs) {
    return {
      status: 'changed',
      sha256: null,
      bytesRead: expectedSizeBytes,
    };
  }

  return {
    status: 'ok',
    sha256,
    bytesRead: expectedSizeBytes,
  };
}

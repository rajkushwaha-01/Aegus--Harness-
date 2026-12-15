import fs from 'node:fs/promises';
import type { ScannedFile, ScanWarning } from '@aegus/contracts';
import type { DiscoveredFileCandidate } from '../types/internal-types.js';
import { toErrorMessage } from '../utils/error-utils.js';
import { extractExtension } from '../utils/extension-utils.js';
import { hashFileSha256 } from './file-hasher.js';

export interface FileMetadataResult {
  readonly file: ScannedFile;
  readonly warning?: ScanWarning;
}

/**
 * Collects filesystem metadata and a streaming SHA-256 hash for a discovered file candidate.
 */
export async function collectFileMetadata(
  candidate: DiscoveredFileCandidate,
  maxFileSizeBytes: number,
  signal?: AbortSignal
): Promise<FileMetadataResult> {
  const extension = extractExtension(candidate.name);

  let stat;
  try {
    stat = await fs.lstat(candidate.absolutePath);
  } catch (error: unknown) {
    return {
      file: {
        relativePath: candidate.scopedRelativePath,
        name: candidate.name,
        extension,
        sizeBytes: 0,
        modifiedAt: new Date(0).toISOString(),
        sha256: null,
        fileType: 'unreadable',
        status: 'failed',
      },
      warning: {
        code: 'FILE_READ_FAILED',
        message: `Failed to stat file "${candidate.scopedRelativePath}": ${toErrorMessage(error)}`,
        path: candidate.scopedRelativePath,
        severity: 'warning',
      },
    };
  }

  const sizeBytes = stat.size;
  const modifiedAt = stat.mtime.toISOString();

  if (sizeBytes > maxFileSizeBytes) {
    return {
      file: {
        relativePath: candidate.scopedRelativePath,
        name: candidate.name,
        extension,
        sizeBytes,
        modifiedAt,
        sha256: null,
        fileType: 'oversized',
        status: 'skipped',
      },
      warning: {
        code: 'FILE_OVERSIZED',
        message: `Skipped file "${candidate.scopedRelativePath}" (${String(sizeBytes)} bytes exceeds limit of ${String(maxFileSizeBytes)} bytes)`,
        path: candidate.scopedRelativePath,
        severity: 'warning',
      },
    };
  }

  try {
    const hashResult = await hashFileSha256(
      candidate.absolutePath,
      sizeBytes,
      stat.mtimeMs,
      signal
    );

    if (hashResult.status === 'changed') {
      return {
        file: {
          relativePath: candidate.scopedRelativePath,
          name: candidate.name,
          extension,
          sizeBytes,
          modifiedAt,
          sha256: null,
          fileType: sizeBytes === 0 ? 'empty' : 'regular',
          status: 'failed',
        },
        warning: {
          code: 'FILE_CHANGED_DURING_SCAN',
          message: `File "${candidate.scopedRelativePath}" changed while hashing`,
          path: candidate.scopedRelativePath,
          severity: 'warning',
        },
      };
    }

    return {
      file: {
        relativePath: candidate.scopedRelativePath,
        name: candidate.name,
        extension,
        sizeBytes,
        modifiedAt,
        sha256: hashResult.sha256,
        fileType: sizeBytes === 0 ? 'empty' : 'regular',
        status: 'analyzed',
      },
    };
  } catch (error: unknown) {
    if (signal?.aborted) {
      throw error;
    }
    return {
      file: {
        relativePath: candidate.scopedRelativePath,
        name: candidate.name,
        extension,
        sizeBytes,
        modifiedAt,
        sha256: null,
        fileType: 'unreadable',
        status: 'failed',
      },
      warning: {
        code: 'FILE_HASH_FAILED',
        message: `Failed to hash file "${candidate.scopedRelativePath}": ${toErrorMessage(error)}`,
        path: candidate.scopedRelativePath,
        severity: 'warning',
      },
    };
  }
}

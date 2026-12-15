import { randomUUID } from 'node:crypto';
import {
  type ScanInput,
  ScanInputSchema,
  type ScanResult,
  ScanResultSchema,
  type ScanResultStatus,
  type ScanStatus,
} from '@aegus/contracts';
import { createLogger, type Logger } from '@aegus/telemetry';
import { walkWorkspaceRoot } from '../discovery/file-walker.js';
import { discoverWorkspaceRoots } from '../discovery/workspace-discovery.js';
import { IgnoreEngine } from '../filtering/ignore-engine.js';
import { SafetyFilter } from '../filtering/safety-filter.js';
import { collectFileMetadata } from '../metadata/file-metadata.js';
import { ScanReporter } from '../reporting/scan-reporter.js';
import type {
  DiscoveredFileCandidate,
  ScanProgressCallback,
} from '../types/internal-types.js';
import { ScannerError, toErrorMessage } from '../utils/error-utils.js';

export const DEFAULT_MAX_FILES = 50_000;
export const DEFAULT_MAX_DEPTH = 32;
export const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_CONCURRENCY = 8;

function isSignalAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

export interface ScanExecutionOptions {
  readonly scanId?: string;
  readonly onProgress?: ScanProgressCallback;
  readonly signal?: AbortSignal;
}

interface ScanRecord {
  readonly scanId: string;
  readonly controller: AbortController;
  readonly startedAt: string;
  state: ScanStatus['state'];
  completedAt: string | null;
  filesDiscovered: number;
  filesAnalyzed: number;
}

/**
 * Coordinates input validation, workspace discovery, bounded-concurrency metadata collection,
 * cancellation, and deterministic result assembly across one or more workspace roots.
 */
export class ScanCoordinator {
  private readonly logger: Logger;
  private readonly scans = new Map<string, ScanRecord>();
  private readonly inFlightPromises = new Set<Promise<ScanResult>>();
  private disposed = false;

  public constructor(logger?: Logger) {
    this.logger = logger ?? createLogger({ component: 'project-scanner' });
  }

  public getStatus(scanId: string): ScanStatus | undefined {
    const record = this.scans.get(scanId);
    if (!record) {
      return undefined;
    }
    return {
      scanId: record.scanId,
      state: record.state,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
      filesDiscovered: record.filesDiscovered,
      filesAnalyzed: record.filesAnalyzed,
    };
  }

  public async cancel(scanId: string): Promise<void> {
    const record = this.scans.get(scanId);
    if (!record || record.state !== 'running') {
      return;
    }
    this.logger.info('Cancelling active workspace scan', { scanId });
    record.controller.abort();
    await Promise.resolve();
  }

  public async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const record of this.scans.values()) {
      if (record.state === 'running') {
        record.controller.abort();
      }
    }
    await Promise.allSettled([...this.inFlightPromises]);
  }

  public async execute(input: ScanInput, options: ScanExecutionOptions = {}): Promise<ScanResult> {
    if (this.disposed) {
      throw new ScannerError({
        code: 'SCANNER_DISPOSED',
        message: 'Cannot start a scan after the scanner has been disposed',
        recoverable: false,
      });
    }

    const parsedInput = ScanInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new ScannerError({
        code: 'INVALID_SCAN_INPUT',
        message: `Invalid scan input: ${parsedInput.error.issues.map((i) => i.message).join('; ')}`,
        details: { issues: parsedInput.error.issues },
        recoverable: false,
      });
    }

    const validatedInput = parsedInput.data;
    const scanId = options.scanId ?? randomUUID();
    const controller = new AbortController();

    if (options.signal) {
      if (options.signal.aborted) {
        controller.abort();
      } else {
        options.signal.addEventListener(
          'abort',
          () => {
            controller.abort();
          },
          { once: true }
        );
      }
    }

    const startedAt = new Date().toISOString();
    const record: ScanRecord = {
      scanId,
      controller,
      startedAt,
      state: 'running',
      completedAt: null,
      filesDiscovered: 0,
      filesAnalyzed: 0,
    };
    this.scans.set(scanId, record);

    const runPromise = this.runScan(validatedInput, record, options.onProgress);
    this.inFlightPromises.add(runPromise);

    try {
      return await runPromise;
    } finally {
      this.inFlightPromises.delete(runPromise);
    }
  }

  private async runScan(
    input: ScanInput,
    record: ScanRecord,
    onProgress?: ScanProgressCallback
  ): Promise<ScanResult> {
    const startMs = performance.now();
    const reporter = new ScanReporter();

    const maxFiles = input.maxFiles ?? DEFAULT_MAX_FILES;
    const maxDepth = input.maxDepth ?? DEFAULT_MAX_DEPTH;
    const maxFileSizeBytes = input.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;
    const concurrency = input.concurrency ?? DEFAULT_CONCURRENCY;

    let resolvedRoots: string[] = [...input.workspaceRoots];
    let hasFailures = false;
    let limitReached = false;

    try {
      const validatedRoots = await discoverWorkspaceRoots(input.workspaceRoots);
      resolvedRoots = validatedRoots.map((r) => r.resolvedPath);
      const isMultiRoot = validatedRoots.length > 1;

      const ignoreEngine = new IgnoreEngine({
        exclude: input.exclude,
        include: input.include,
      });
      const safetyFilter = new SafetyFilter();

      const allCandidates: DiscoveredFileCandidate[] = [];

      for (const root of validatedRoots) {
        if (record.controller.signal.aborted) {
          break;
        }

        const walkResult = await walkWorkspaceRoot({
          root,
          isMultiRoot,
          ignoreEngine,
          safetyFilter,
          maxDepth,
          maxFiles,
          remainingFileBudget: () => Math.max(0, maxFiles - allCandidates.length),
          signal: record.controller.signal,
        });

        for (const dir of walkResult.directories) {
          reporter.addDirectory({
            relativePath: dir.scopedRelativePath,
            name: dir.name,
            depth: dir.depth,
          });
        }

        for (const warning of walkResult.warnings) {
          reporter.addWarning(warning);
          if (warning.code === 'DIRECTORY_UNREADABLE') {
            hasFailures = true;
          }
        }

        reporter.addExcludedFiles(walkResult.filesExcluded);
        allCandidates.push(...walkResult.files);
        record.filesDiscovered = allCandidates.length;

        if (walkResult.limitReached) {
          limitReached = true;
          reporter.addWarning({
            code: 'MAX_FILES_REACHED',
            message: `Reached maximum file limit (${String(maxFiles)}); remaining files were not discovered`,
            path: root.resolvedPath,
            severity: 'warning',
          });
          break;
        }

        onProgress?.({
          scanId: record.scanId,
          phase: 'discovering',
          filesDiscovered: record.filesDiscovered,
          filesAnalyzed: 0,
        });
      }

      if (!isSignalAborted(record.controller.signal) && allCandidates.length > 0) {
        let cursor = 0;
        const workerCount = Math.min(concurrency, allCandidates.length);

        const worker = async (): Promise<void> => {
          while (!isSignalAborted(record.controller.signal)) {
            const index = cursor;
            cursor += 1;
            const candidate = allCandidates[index];
            if (!candidate) {
              return;
            }

            try {
              const metadataResult = await collectFileMetadata(
                candidate,
                maxFileSizeBytes,
                record.controller.signal
              );
              reporter.addFile(metadataResult.file);
              if (metadataResult.warning) {
                reporter.addWarning(metadataResult.warning);
              }
              if (metadataResult.file.status === 'analyzed') {
                record.filesAnalyzed += 1;
              } else if (metadataResult.file.status === 'failed') {
                hasFailures = true;
              }

              onProgress?.({
                scanId: record.scanId,
                phase: 'analyzing',
                filesDiscovered: record.filesDiscovered,
                filesAnalyzed: record.filesAnalyzed,
                currentPath: candidate.scopedRelativePath,
              });
            } catch (error: unknown) {
              if (isSignalAborted(record.controller.signal)) {
                return;
              }
              hasFailures = true;
              reporter.addWarning({
                code: 'FILE_METADATA_ERROR',
                message: `Unexpected error processing "${candidate.scopedRelativePath}": ${toErrorMessage(error)}`,
                path: candidate.scopedRelativePath,
                severity: 'warning',
              });
            }
          }
        };

        await Promise.all(Array.from({ length: workerCount }, () => worker()));
      }

      const durationMs = Math.max(0, Math.round((performance.now() - startMs) * 100) / 100);
      const completedAt = new Date().toISOString();

      let status: ScanResultStatus = 'completed';
      if (isSignalAborted(record.controller.signal)) {
        status = 'cancelled';
      } else if (hasFailures || limitReached) {
        status = 'partial';
      }

      record.state = status;
      record.completedAt = completedAt;

      onProgress?.({
        scanId: record.scanId,
        phase: 'finalizing',
        filesDiscovered: record.filesDiscovered,
        filesAnalyzed: record.filesAnalyzed,
      });

      const result = reporter.buildResult({
        scanId: record.scanId,
        startedAt: record.startedAt,
        completedAt,
        workspaceRoots: resolvedRoots,
        durationMs,
        status,
      });

      this.logger.info('Workspace scan finished', {
        scanId: record.scanId,
        status,
        filesDiscovered: result.statistics.filesDiscovered,
        filesAnalyzed: result.statistics.filesAnalyzed,
        durationMs,
      });

      return ScanResultSchema.parse(result);
    } catch (error: unknown) {
      const durationMs = Math.max(0, Math.round((performance.now() - startMs) * 100) / 100);
      const completedAt = new Date().toISOString();

      if (record.controller.signal.aborted) {
        record.state = 'cancelled';
        record.completedAt = completedAt;
        return ScanResultSchema.parse(
          reporter.buildResult({
            scanId: record.scanId,
            startedAt: record.startedAt,
            completedAt,
            workspaceRoots: resolvedRoots,
            durationMs,
            status: 'cancelled',
          })
        );
      }

      record.state = 'failed';
      record.completedAt = completedAt;

      const appError =
        error instanceof ScannerError
          ? error.applicationError
          : {
              code: 'SCAN_FAILED',
              message: toErrorMessage(error),
              recoverable: false,
            };

      reporter.addWarning({
        code: appError.code,
        message: appError.message,
        path: resolvedRoots[0] ?? '',
        severity: 'error',
      });

      this.logger.error('Workspace scan failed', {
        scanId: record.scanId,
        code: appError.code,
        message: appError.message,
      });

      return ScanResultSchema.parse(
        reporter.buildResult({
          scanId: record.scanId,
          startedAt: record.startedAt,
          completedAt,
          workspaceRoots: resolvedRoots,
          durationMs,
          status: 'failed',
        })
      );
    }
  }
}

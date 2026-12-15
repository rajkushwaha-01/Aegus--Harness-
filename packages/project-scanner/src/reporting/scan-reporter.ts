import type {
  ScannedDirectory,
  ScannedFile,
  ScanResult,
  ScanResultStatus,
  ScanStatistics,
  ScanWarning,
} from '@aegus/contracts';

/**
 * Aggregates scan outputs into a deterministic, sorted {@link ScanResult}.
 */
export class ScanReporter {
  private readonly files: ScannedFile[] = [];
  private readonly directories: ScannedDirectory[] = [];
  private readonly warnings: ScanWarning[] = [];
  private filesExcluded = 0;

  public addFile(file: ScannedFile): void {
    this.files.push(file);
  }

  public addDirectory(directory: ScannedDirectory): void {
    this.directories.push(directory);
  }

  public addWarning(warning: ScanWarning): void {
    this.warnings.push(warning);
  }

  public addExcludedFiles(count: number): void {
    this.filesExcluded += count;
  }

  public getStatistics(durationMs: number): ScanStatistics {
    let filesAnalyzed = 0;
    let filesSkipped = 0;
    let bytesAnalyzed = 0;

    for (const file of this.files) {
      if (file.status === 'analyzed') {
        filesAnalyzed += 1;
        bytesAnalyzed += file.sizeBytes;
      } else if (file.status === 'skipped') {
        filesSkipped += 1;
      }
    }

    return {
      filesDiscovered: this.files.length,
      filesAnalyzed,
      filesSkipped,
      filesExcluded: this.filesExcluded,
      directoriesDiscovered: this.directories.length,
      bytesAnalyzed,
      durationMs,
    };
  }

  public buildResult(params: {
    readonly scanId: string;
    readonly startedAt: string;
    readonly completedAt: string;
    readonly workspaceRoots: readonly string[];
    readonly durationMs: number;
    readonly status: ScanResultStatus;
  }): ScanResult {
    const sortedFiles = [...this.files].sort((a, b) =>
      a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0
    );
    const sortedDirectories = [...this.directories].sort((a, b) =>
      a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0
    );

    return {
      scanId: params.scanId,
      startedAt: params.startedAt,
      completedAt: params.completedAt,
      workspaceRoots: [...params.workspaceRoots],
      files: sortedFiles,
      directories: sortedDirectories,
      statistics: this.getStatistics(params.durationMs),
      warnings: [...this.warnings],
      status: params.status,
    };
  }
}

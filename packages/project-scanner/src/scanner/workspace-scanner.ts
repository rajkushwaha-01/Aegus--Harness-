import type { ScanInput, ScanResult, ScanStatus } from '@aegus/contracts';
import type { Logger } from '@aegus/telemetry';
import { ScanCoordinator, type ScanExecutionOptions } from './scan-coordinator.js';

/**
 * Public interface for deterministic workspace scanning.
 */
export interface ProjectScanner {
  scan(input: ScanInput, options?: ScanExecutionOptions): Promise<ScanResult>;
  cancel(scanId: string): Promise<void>;
  getStatus(scanId: string): ScanStatus | undefined;
  dispose(): Promise<void>;
}

/**
 * Default {@link ProjectScanner} implementation backed by {@link ScanCoordinator}.
 */
export class WorkspaceScanner implements ProjectScanner {
  private readonly coordinator: ScanCoordinator;

  public constructor(logger?: Logger) {
    this.coordinator = new ScanCoordinator(logger);
  }

  public scan(input: ScanInput, options?: ScanExecutionOptions): Promise<ScanResult> {
    return this.coordinator.execute(input, options);
  }

  public cancel(scanId: string): Promise<void> {
    return this.coordinator.cancel(scanId);
  }

  public getStatus(scanId: string): ScanStatus | undefined {
    return this.coordinator.getStatus(scanId);
  }

  public dispose(): Promise<void> {
    return this.coordinator.dispose();
  }
}

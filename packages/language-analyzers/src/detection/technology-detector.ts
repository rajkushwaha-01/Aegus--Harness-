import {
  type TechnologyDetectionInput,
  TechnologyDetectionInputSchema,
  type TechnologyDetectionResult,
  TechnologyDetectionResultSchema,
  type TechnologyDetectionWarning,
} from '@aegus/contracts';
import { createLogger, type Logger } from '@aegus/telemetry';
import { readJavaManifests } from '../manifests/java-manifest-reader.js';
import { readPackageJsonManifests } from '../manifests/package-json-reader.js';
import { readPythonManifests } from '../manifests/python-manifest-reader.js';
import { readRustAndEcosystemManifests } from '../manifests/rust-manifest-reader.js';
import { TechnologyRegistry } from '../registry/technology-registry.js';
import type { DetectionContext } from '../types/internal-types.js';
import { SafeFileReader } from '../utils/safe-file-reader.js';
import { detectBuildTools } from './build-tool-detector.js';
import { detectConfigurations } from './configuration-detector.js';
import { detectFrameworks } from './framework-detector.js';
import { detectLanguages } from './language-detector.js';
import { detectLibraries } from './library-detector.js';
import { detectPackageManagers } from './package-manager-detector.js';

/**
 * Public interface for deterministic technology detection from a {@link ScanResult}.
 */
export interface TechnologyDetector {
  detect(input: TechnologyDetectionInput): Promise<TechnologyDetectionResult>;
}

/**
 * Deterministic, registry-driven implementation of {@link TechnologyDetector}.
 */
export class DeterministicTechnologyDetector implements TechnologyDetector {
  private readonly logger: Logger;
  private readonly registry: TechnologyRegistry;

  public constructor(options: { readonly logger?: Logger; readonly registry?: TechnologyRegistry } = {}) {
    this.logger = options.logger ?? createLogger({ component: 'language-analyzers' });
    this.registry = options.registry ?? new TechnologyRegistry();
  }

  public async detect(input: TechnologyDetectionInput): Promise<TechnologyDetectionResult> {
    const parsed = TechnologyDetectionInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(
        `Invalid TechnologyDetectionInput: ${parsed.error.issues.map((i) => i.message).join('; ')}`
      );
    }

    const { scanResult, maxManifestBytes } = parsed.data;
    const workspaceId =
      parsed.data.workspaceId ?? scanResult.workspaceRoots[0] ?? 'unknown-workspace';
    const warnings: TechnologyDetectionWarning[] = [];

    if (scanResult.status === 'failed' || scanResult.status === 'cancelled') {
      warnings.push({
        code: 'SCAN_NOT_COMPLETED',
        message: `Scan "${scanResult.scanId}" ended with status "${scanResult.status}"`,
        path: '',
        severity: scanResult.status === 'failed' ? 'error' : 'warning',
      });

      return TechnologyDetectionResultSchema.parse({
        workspaceId,
        scanId: scanResult.scanId,
        detectedAt: new Date().toISOString(),
        languages: [],
        frameworks: [],
        libraries: [],
        packageManagers: [],
        buildTools: [],
        configurations: [],
        warnings,
        status: scanResult.status === 'failed' ? 'failed' : 'partial',
      });
    }

    const reader = new SafeFileReader({
      workspaceRoots: scanResult.workspaceRoots,
      ...(maxManifestBytes !== undefined ? { maxBytes: maxManifestBytes } : {}),
      warnings,
    });

    const readEligibleFile = (file: (typeof scanResult.files)[number]): Promise<string | null> =>
      reader.readText(file);

    const [packageJsons, pythonManifests, javaManifests, otherEcosystemManifests] =
      await Promise.all([
        readPackageJsonManifests(scanResult.files, readEligibleFile, warnings),
        readPythonManifests(scanResult.files, readEligibleFile),
        readJavaManifests(scanResult.files, readEligibleFile),
        readRustAndEcosystemManifests(scanResult.files, readEligibleFile, warnings),
      ]);

    const context: DetectionContext = {
      files: scanResult.files,
      warnings,
      packageJsons,
      otherManifests: [...pythonManifests, ...javaManifests, ...otherEcosystemManifests],
      readEligibleFile,
    };

    const languages = detectLanguages(context);
    const frameworks = detectFrameworks(context, this.registry);
    const libraries = detectLibraries(context, this.registry);
    const packageManagers = detectPackageManagers(context, this.registry);
    const buildTools = detectBuildTools(context, this.registry);
    const configurations = detectConfigurations(context, this.registry);

    const hasErrors = warnings.some((w) => w.severity === 'error');
    const hasWarnings = warnings.length > 0 || scanResult.status === 'partial';
    const status = hasErrors ? 'failed' : hasWarnings ? 'partial' : 'completed';

    const result = TechnologyDetectionResultSchema.parse({
      workspaceId,
      scanId: scanResult.scanId,
      detectedAt: new Date().toISOString(),
      languages,
      frameworks,
      libraries,
      packageManagers,
      buildTools,
      configurations,
      warnings,
      status,
    });

    this.logger.info('Technology detection finished', {
      scanId: scanResult.scanId,
      languages: languages.length,
      frameworks: frameworks.length,
      libraries: libraries.length,
      packageManagers: packageManagers.length,
      buildTools: buildTools.length,
      configurations: configurations.length,
      warnings: warnings.length,
    });

    return result;
  }
}

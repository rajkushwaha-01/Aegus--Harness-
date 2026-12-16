import {
  type ScannedFile,
  type SourceAnalysisInput,
  SourceAnalysisInputSchema,
  type SourceAnalysisResult,
  SourceAnalysisResultSchema,
  type SourceAnalysisWarning,
  type SourceFileAnalysis,
} from '@aegus/contracts';
import { createLogger, type Logger } from '@aegus/telemetry';
import { extractCalls } from '../extractors/call-extractor.js';
import { extractExports } from '../extractors/export-extractor.js';
import { attachImportResolution, extractImports } from '../extractors/import-extractor.js';
import { extractSymbols } from '../extractors/symbol-extractor.js';
import {
  getSourceLanguage,
  parseTypeScriptAst,
  SUPPORTED_SOURCE_EXTENSIONS,
} from '../parser/typescript-ast-parser.js';
import {
  ImportResolver,
  parseTsConfigPaths,
  type TsPathConfig,
} from '../resolvers/import-resolver.js';
import { SafeFileReader } from '../utils/safe-file-reader.js';
import { analyzeReactPatterns } from './react-analyzer.js';

export const DEFAULT_MAX_SOURCE_FILE_BYTES = 1024 * 1024;
export const DEFAULT_ANALYSIS_CONCURRENCY = 8;

export interface SourceAnalysisOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (analyzed: number, total: number, currentPath?: string) => void;
}

/**
 * Public interface for deterministic AST-based source code intelligence.
 */
export interface SourceCodeAnalyzer {
  analyze(
    input: SourceAnalysisInput,
    options?: SourceAnalysisOptions
  ): Promise<SourceAnalysisResult>;
}

/**
 * Deterministic TypeScript/JavaScript AST source code analyzer using the TypeScript Compiler API.
 */
export class TypeScriptSourceCodeAnalyzer implements SourceCodeAnalyzer {
  private readonly logger: Logger;

  public constructor(options: { readonly logger?: Logger } = {}) {
    this.logger = options.logger ?? createLogger({ component: 'source-analyzer' });
  }

  public async analyze(
    input: SourceAnalysisInput,
    options: SourceAnalysisOptions = {}
  ): Promise<SourceAnalysisResult> {
    const startMs = performance.now();
    const parsedInput = SourceAnalysisInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new Error(
        `Invalid SourceAnalysisInput: ${parsedInput.error.issues.map((i) => i.message).join('; ')}`
      );
    }

    const { scanResult } = parsedInput.data;
    const workspaceId =
      parsedInput.data.workspaceId ?? scanResult.workspaceRoots[0] ?? 'unknown-workspace';
    const maxSourceFileBytes =
      parsedInput.data.maxSourceFileBytes ?? DEFAULT_MAX_SOURCE_FILE_BYTES;
    const concurrency = parsedInput.data.concurrency ?? DEFAULT_ANALYSIS_CONCURRENCY;

    const warnings: SourceAnalysisWarning[] = [];

    if (scanResult.status === 'failed' || scanResult.status === 'cancelled') {
      warnings.push({
        code: 'SCAN_NOT_COMPLETED',
        message: `Scan "${scanResult.scanId}" ended with status "${scanResult.status}"`,
        path: '',
        severity: scanResult.status === 'failed' ? 'error' : 'warning',
      });

      return SourceAnalysisResultSchema.parse({
        workspaceId,
        scanId: scanResult.scanId,
        analyzedAt: new Date().toISOString(),
        analyzedFiles: [],
        skippedFiles: [],
        unsupportedFiles: [],
        warnings,
        statistics: {
          filesConsidered: 0,
          filesAnalyzed: 0,
          filesSkipped: 0,
          filesUnsupported: 0,
          filesFailed: 0,
          totalSymbols: 0,
          totalImports: 0,
          totalExports: 0,
          totalCalls: 0,
          durationMs: Math.round((performance.now() - startMs) * 100) / 100,
        },
        status: scanResult.status === 'failed' ? 'failed' : 'cancelled',
      });
    }

    const readerWarnings: SourceAnalysisWarning[] = [];
    const reader = new SafeFileReader({
      workspaceRoots: scanResult.workspaceRoots,
      maxBytes: maxSourceFileBytes,
      cacheReads: false,
      warnings: readerWarnings,
    });

    // Load tsconfig path aliases if present
    const tsConfigs: TsPathConfig[] = [];
    for (const file of scanResult.files) {
      if (file.status === 'analyzed' && file.name === 'tsconfig.json') {
        const content = await reader.readText(file);
        if (content !== null) {
          const cfg = parseTsConfigPaths(file.relativePath, content);
          if (cfg) {
            tsConfigs.push(cfg);
          }
        }
      }
    }

    const importResolver = new ImportResolver(scanResult.files, tsConfigs);

    const eligibleFiles: ScannedFile[] = [];
    const skippedFiles: string[] = [];
    const unsupportedFiles: string[] = [];

    for (const file of scanResult.files) {
      if (!SUPPORTED_SOURCE_EXTENSIONS.has(file.extension)) {
        unsupportedFiles.push(file.relativePath);
        continue;
      }

      if (file.status !== 'analyzed') {
        skippedFiles.push(file.relativePath);
        continue;
      }

      if (file.sizeBytes > maxSourceFileBytes) {
        skippedFiles.push(file.relativePath);
        warnings.push({
          code: 'SOURCE_FILE_TOO_LARGE',
          message: `Skipped "${file.relativePath}" (${String(file.sizeBytes)} bytes exceeds limit of ${String(maxSourceFileBytes)} bytes)`,
          path: file.relativePath,
          severity: 'warning',
        });
        continue;
      }

      eligibleFiles.push(file);
    }

    const analyzedFiles: SourceFileAnalysis[] = [];
    let cursor = 0;
    let completedCount = 0;
    let failedCount = 0;

    const workerCount = Math.min(concurrency, Math.max(1, eligibleFiles.length));

    const worker = async (): Promise<void> => {
      while (!options.signal?.aborted) {
        const index = cursor;
        cursor += 1;
        const file = eligibleFiles[index];
        if (!file) {
          return;
        }

        const language = getSourceLanguage(file.extension) ?? 'typescript';
        const content = await reader.readText(file);

        if (content === null) {
          failedCount += 1;
          analyzedFiles.push({
            filePath: file.relativePath,
            language,
            status: 'failed',
            symbols: [],
            imports: [],
            exports: [],
            calls: [],
            jsxUsed: false,
            hookCalls: [],
            parseErrors: ['Unable to read source file'],
          });
          continue;
        }

        const ast = parseTypeScriptAst(file.relativePath, file.extension, content);
        if (ast === null) {
          unsupportedFiles.push(file.relativePath);
          continue;
        }

        if (ast.parseErrors.length > 0) {
          warnings.push({
            code: 'SYNTAX_ERRORS',
            message: `Parsed "${file.relativePath}" with ${String(ast.parseErrors.length)} syntax error(s)`,
            path: file.relativePath,
            severity: 'warning',
          });
        }

        const rawImports = extractImports(file.relativePath, ast.sourceFile);
        const imports = rawImports.map((imp) => {
          const res = importResolver.resolve(file.relativePath, imp.specifier);
          return attachImportResolution(imp, res.resolutionStatus, res.resolvedPath);
        });

        const exports = extractExports(file.relativePath, ast.sourceFile);
        const baseSymbols = extractSymbols(file.relativePath, ast.sourceFile);
        const reactAnalysis = analyzeReactPatterns(
          file.extension,
          ast.sourceFile,
          imports,
          baseSymbols
        );
        const calls = extractCalls(file.relativePath, ast.sourceFile, reactAnalysis.symbols);

        analyzedFiles.push({
          filePath: file.relativePath,
          language: ast.language,
          status: 'analyzed',
          symbols: reactAnalysis.symbols,
          imports,
          exports,
          calls,
          jsxUsed: reactAnalysis.jsxUsed,
          hookCalls: reactAnalysis.hookCalls,
          parseErrors: ast.parseErrors,
        });

        completedCount += 1;
        options.onProgress?.(completedCount, eligibleFiles.length, file.relativePath);
      }
    };

    if (eligibleFiles.length > 0 && !options.signal?.aborted) {
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    }

    warnings.push(...readerWarnings);

    // Deterministic ordering
    analyzedFiles.sort((a, b) => a.filePath.localeCompare(b.filePath));
    skippedFiles.sort((a, b) => a.localeCompare(b));
    unsupportedFiles.sort((a, b) => a.localeCompare(b));

    let totalSymbols = 0;
    let totalImports = 0;
    let totalExports = 0;
    let totalCalls = 0;
    for (const file of analyzedFiles) {
      totalSymbols += file.symbols.length;
      totalImports += file.imports.length;
      totalExports += file.exports.length;
      totalCalls += file.calls.length;
    }

    const durationMs = Math.max(0, Math.round((performance.now() - startMs) * 100) / 100);
    const isCancelled = options.signal?.aborted ?? false;
    const status = isCancelled
      ? 'cancelled'
      : failedCount > 0 || warnings.length > 0 || scanResult.status === 'partial'
        ? 'partial'
        : 'completed';

    const result = SourceAnalysisResultSchema.parse({
      workspaceId,
      scanId: scanResult.scanId,
      analyzedAt: new Date().toISOString(),
      analyzedFiles,
      skippedFiles,
      unsupportedFiles,
      warnings,
      statistics: {
        filesConsidered: scanResult.files.length,
        filesAnalyzed: analyzedFiles.filter((f) => f.status === 'analyzed').length,
        filesSkipped: skippedFiles.length,
        filesUnsupported: unsupportedFiles.length,
        filesFailed: failedCount,
        totalSymbols,
        totalImports,
        totalExports,
        totalCalls,
        durationMs,
      },
      status,
    });

    this.logger.info('Source code analysis finished', {
      scanId: scanResult.scanId,
      status,
      filesAnalyzed: result.statistics.filesAnalyzed,
      totalSymbols,
      totalImports,
      totalExports,
      totalCalls,
      durationMs,
    });

    return result;
  }
}

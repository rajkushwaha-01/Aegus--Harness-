export {
  DeterministicTechnologyDetector,
  type TechnologyDetector,
} from './detection/technology-detector.js';

export { detectLanguages } from './detection/language-detector.js';
export { detectFrameworks } from './detection/framework-detector.js';
export { detectLibraries } from './detection/library-detector.js';
export { detectPackageManagers } from './detection/package-manager-detector.js';
export { detectBuildTools } from './detection/build-tool-detector.js';
export { detectConfigurations } from './detection/configuration-detector.js';

export {
  calculateHeuristicConfidence,
  inferDetectionMethod,
} from './evidence/confidence-calculator.js';
export { EvidenceCollector, type CollectedTechnologyGroup } from './evidence/evidence-collector.js';

export { TechnologyRegistry } from './registry/technology-registry.js';
export { LANGUAGE_RULES, TECHNOLOGY_RULES } from './registry/detection-rules.js';
export { SafeFileReader, DEFAULT_MAX_MANIFEST_BYTES } from './utils/safe-file-reader.js';

export {
  TypeScriptSourceCodeAnalyzer,
  DEFAULT_MAX_SOURCE_FILE_BYTES,
  DEFAULT_ANALYSIS_CONCURRENCY,
  type SourceCodeAnalyzer,
  type SourceAnalysisOptions,
} from './analyzers/source-code-analyzer.js';
export { analyzeReactPatterns, type ReactAnalysisResult } from './analyzers/react-analyzer.js';
export {
  ImportResolver,
  parseTsConfigPaths,
  type TsPathConfig,
  type ImportResolution,
} from './resolvers/import-resolver.js';
export {
  parseTypeScriptAst,
  getSourceLanguage,
  SUPPORTED_SOURCE_EXTENSIONS,
  type ParsedSourceAst,
} from './parser/typescript-ast-parser.js';

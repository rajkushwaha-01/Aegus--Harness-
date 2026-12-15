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

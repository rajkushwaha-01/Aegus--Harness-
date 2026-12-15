/**
 * Built-in directory names always excluded from workspace traversal.
 */
export const BUILTIN_EXCLUDED_DIRECTORIES: readonly string[] = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  'vendor',
  '.venv',
  '__pycache__',
];

/**
 * Aegus-specific internal directories and generated outputs excluded from scanning.
 */
export const AEGUS_EXCLUDED_PATHS: readonly string[] = [
  '.aegus/cache',
  '.aegus/logs',
  '*.aegus-scan.json',
];

/**
 * Default sensitive file patterns excluded by the safety filter.
 */
export const DEFAULT_SENSITIVE_PATTERNS: readonly string[] = [
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  'id_rsa*',
  'credentials.json',
  '*.p12',
  '*.pfx',
  '*.jks',
  '.npmrc',
  '.pypirc',
];

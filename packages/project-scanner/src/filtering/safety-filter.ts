import { DEFAULT_SENSITIVE_PATTERNS } from './exclusion-rules.js';

function compileGlobPattern(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]');
  return new RegExp(`^${escaped}$`, 'i');
}

export interface SafetyFilterDecision {
  readonly excluded: boolean;
  readonly matchedPattern?: string;
}

/**
 * Filters out secret-bearing and private credential files so their contents are never hashed or exported.
 */
export class SafetyFilter {
  private readonly compiledRules: ReadonlyArray<{ pattern: string; regex: RegExp }>;

  public constructor(additionalPatterns: readonly string[] = []) {
    const uniquePatterns = new Set([...DEFAULT_SENSITIVE_PATTERNS, ...additionalPatterns]);
    this.compiledRules = [...uniquePatterns].map((pattern) => ({
      pattern,
      regex: compileGlobPattern(pattern),
    }));
  }

  /**
   * Evaluates whether a file should be excluded for safety reasons.
   */
  public evaluate(relativePath: string, fileName: string): SafetyFilterDecision {
    for (const rule of this.compiledRules) {
      if (rule.regex.test(fileName) || rule.regex.test(relativePath)) {
        return { excluded: true, matchedPattern: rule.pattern };
      }
    }
    return { excluded: false };
  }
}

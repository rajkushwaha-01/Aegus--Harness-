import { AEGUS_EXCLUDED_PATHS, BUILTIN_EXCLUDED_DIRECTORIES } from './exclusion-rules.js';

interface CompiledGitignoreRule {
  readonly raw: string;
  readonly negated: boolean;
  readonly directoryOnly: boolean;
  readonly anchored: boolean;
  readonly regex: RegExp;
}

export interface GitignoreScope {
  /** Relative path from workspace root to the directory containing the .gitignore ('' for root). */
  readonly baseDir: string;
  readonly rules: readonly CompiledGitignoreRule[];
}

export interface IgnoreEvaluation {
  readonly ignored: boolean;
  readonly reason?: 'builtin' | 'aegus' | 'gitignore' | 'user_exclude' | 'not_included';
  readonly matchedRule?: string;
}

function globToRegexSource(glob: string): string {
  let out = '';
  let i = 0;
  while (i < glob.length) {
    const ch = glob[i] ?? '';
    const next = glob[i + 1];
    if (ch === '*' && next === '*') {
      const afterNext = glob[i + 2];
      if (afterNext === '/') {
        out += '(?:.*/)?';
        i += 3;
      } else {
        out += '.*';
        i += 2;
      }
    } else if (ch === '*') {
      out += '[^/]*';
      i += 1;
    } else if (ch === '?') {
      out += '[^/]';
      i += 1;
    } else if ('.+^${}()|[]\\'.includes(ch)) {
      out += `\\${ch}`;
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

function compileRule(rawLine: string): CompiledGitignoreRule | null {
  const trimmed = rawLine.trim();
  if (trimmed === '' || trimmed.startsWith('#')) {
    return null;
  }

  let pattern = trimmed;
  let negated = false;
  if (pattern.startsWith('!')) {
    negated = true;
    pattern = pattern.slice(1);
  }

  if (pattern === '') {
    return null;
  }

  let directoryOnly = false;
  if (pattern.endsWith('/')) {
    directoryOnly = true;
    pattern = pattern.slice(0, -1);
  }

  let anchored = false;
  if (pattern.startsWith('/')) {
    anchored = true;
    pattern = pattern.slice(1);
  } else if (pattern.includes('/')) {
    anchored = true;
  }

  if (pattern === '') {
    return null;
  }

  const body = globToRegexSource(pattern);
  const regex = anchored ? new RegExp(`^${body}(?:/.*)?$`) : new RegExp(`^(?:.*/)?${body}$`);

  return {
    raw: trimmed,
    negated,
    directoryOnly,
    anchored,
    regex,
  };
}

/**
 * Parses `.gitignore` file contents into compiled rules.
 */
export function parseGitignoreContent(content: string): CompiledGitignoreRule[] {
  const rules: CompiledGitignoreRule[] = [];
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const compiled = compileRule(line);
    if (compiled !== null) {
      rules.push(compiled);
    }
  }
  return rules;
}

function matchesRule(
  rule: CompiledGitignoreRule,
  scopedPath: string,
  isDirectory: boolean
): boolean {
  if (rule.directoryOnly && !isDirectory) {
    // Also match descendants if a parent directory segment matches
    const segments = scopedPath.split('/');
    for (let i = 0; i < segments.length - 1; i++) {
      const prefix = segments.slice(0, i + 1).join('/');
      if (rule.regex.test(prefix)) {
        return true;
      }
    }
    return false;
  }
  return rule.regex.test(scopedPath);
}

/**
 * Evaluates built-in, Aegus-specific, nested `.gitignore`, and user-configured ignore/include rules.
 */
export class IgnoreEngine {
  private readonly builtinDirs = new Set(BUILTIN_EXCLUDED_DIRECTORIES);
  private readonly aegusRules: readonly CompiledGitignoreRule[];
  private readonly userExcludeRules: readonly CompiledGitignoreRule[];
  private readonly userIncludeRules: readonly CompiledGitignoreRule[];

  public constructor(options: {
    readonly exclude?: readonly string[] | undefined;
    readonly include?: readonly string[] | undefined;
  } = {}) {
    this.aegusRules = AEGUS_EXCLUDED_PATHS.map(compileRule).filter(
      (r): r is CompiledGitignoreRule => r !== null
    );
    this.userExcludeRules = (options.exclude ?? [])
      .map(compileRule)
      .filter((r): r is CompiledGitignoreRule => r !== null);
    this.userIncludeRules = (options.include ?? [])
      .map(compileRule)
      .filter((r): r is CompiledGitignoreRule => r !== null);
  }

  /**
   * Evaluates whether a path relative to the workspace root should be ignored.
   */
  public evaluate(
    rootRelativePath: string,
    name: string,
    isDirectory: boolean,
    gitignoreScopes: readonly GitignoreScope[]
  ): IgnoreEvaluation {
    // 1. Built-in directory exclusions (exact segment match, never substring)
    if (isDirectory && this.builtinDirs.has(name)) {
      return { ignored: true, reason: 'builtin', matchedRule: name };
    }

    // 2. Aegus-specific exclusions
    for (const rule of this.aegusRules) {
      if (!rule.negated && matchesRule(rule, rootRelativePath, isDirectory)) {
        return { ignored: true, reason: 'aegus', matchedRule: rule.raw };
      }
    }

    // 3. Nested .gitignore rules (evaluated from root down to deepest scope)
    let gitignored = false;
    let matchedGitignoreRule: string | undefined;

    for (const scope of gitignoreScopes) {
      const scopedPath =
        scope.baseDir === ''
          ? rootRelativePath
          : rootRelativePath.startsWith(`${scope.baseDir}/`)
            ? rootRelativePath.slice(scope.baseDir.length + 1)
            : null;

      if (scopedPath === null || scopedPath === '') {
        continue;
      }

      for (const rule of scope.rules) {
        if (matchesRule(rule, scopedPath, isDirectory)) {
          gitignored = !rule.negated;
          matchedGitignoreRule = rule.raw;
        }
      }
    }

    if (gitignored) {
      return matchedGitignoreRule !== undefined
        ? { ignored: true, reason: 'gitignore', matchedRule: matchedGitignoreRule }
        : { ignored: true, reason: 'gitignore' };
    }

    // 4. User-configured exclusions
    for (const rule of this.userExcludeRules) {
      if (!rule.negated && matchesRule(rule, rootRelativePath, isDirectory)) {
        return { ignored: true, reason: 'user_exclude', matchedRule: rule.raw };
      }
    }

    // 5. Optional user-configured include filter (applies to files only; directories are traversed)
    if (!isDirectory && this.userIncludeRules.length > 0) {
      const included = this.userIncludeRules.some((rule) =>
        matchesRule(rule, rootRelativePath, false)
      );
      if (!included) {
        return { ignored: true, reason: 'not_included' };
      }
    }

    return { ignored: false };
  }
}

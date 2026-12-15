import ts from 'typescript';

export const SUPPORTED_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
]);

export interface ParsedSourceAst {
  readonly sourceFile: ts.SourceFile;
  readonly language: 'javascript' | 'typescript';
  readonly parseErrors: string[];
}

function getScriptKind(extension: string): ts.ScriptKind {
  switch (extension) {
    case '.jsx':
      return ts.ScriptKind.JSX;
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.js':
    case '.mjs':
    case '.cjs':
      return ts.ScriptKind.JS;
    case '.ts':
    case '.mts':
    case '.cts':
    default:
      return ts.ScriptKind.TS;
  }
}

export function getSourceLanguage(extension: string): 'javascript' | 'typescript' | null {
  if (!SUPPORTED_SOURCE_EXTENSIONS.has(extension)) {
    return null;
  }
  return extension === '.js' || extension === '.jsx' || extension === '.mjs' || extension === '.cjs'
    ? 'javascript'
    : 'typescript';
}

/**
 * Parses JavaScript or TypeScript source text into a TypeScript AST without executing code.
 */
export function parseTypeScriptAst(
  filePath: string,
  extension: string,
  content: string
): ParsedSourceAst | null {
  const language = getSourceLanguage(extension);
  if (language === null) {
    return null;
  }

  const scriptKind = getScriptKind(extension);
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind
  );

  // Access internal parseDiagnostics safely if present on the SourceFile
  const parseDiagnostics =
    (sourceFile as ts.SourceFile & { parseDiagnostics?: readonly ts.DiagnosticWithLocation[] })
      .parseDiagnostics ?? [];

  const parseErrors = parseDiagnostics.map((diag) => {
    const line = sourceFile.getLineAndCharacterOfPosition(diag.start).line + 1;
    const text = ts.flattenDiagnosticMessageText(diag.messageText, ' ');
    return `Line ${String(line)}: ${text}`;
  });

  return {
    sourceFile,
    language,
    parseErrors,
  };
}

export function getLineNumber(sourceFile: ts.SourceFile, pos: number): number {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

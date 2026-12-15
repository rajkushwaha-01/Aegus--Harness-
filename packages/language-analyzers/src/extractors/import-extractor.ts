import type { SourceImport, SourceImportKind } from '@aegus/contracts';
import ts from 'typescript';
import { getLineNumber } from '../parser/typescript-ast-parser.js';

export interface RawExtractedImport {
  readonly id: string;
  readonly sourcePath: string;
  readonly specifier: string;
  readonly kind: SourceImportKind;
  readonly importedNames: string[];
  readonly isTypeOnly: boolean;
  readonly line: number;
}

/**
 * Extracts ES module imports, dynamic `import()`, and CommonJS `require()` calls from an AST.
 */
export function extractImports(
  filePath: string,
  sourceFile: ts.SourceFile
): RawExtractedImport[] {
  const imports: RawExtractedImport[] = [];
  let counter = 0;

  const nextId = (line: number): string => {
    counter += 1;
    return `${filePath}#import:${String(line)}:${String(counter)}`;
  };

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const line = getLineNumber(sourceFile, node.getStart(sourceFile));
      const clause = node.importClause;

      if (!clause) {
        imports.push({
          id: nextId(line),
          sourcePath: filePath,
          specifier,
          kind: 'side_effect',
          importedNames: [],
          isTypeOnly: false,
          line,
        });
      } else {
        const isTypeOnly = clause.phaseModifier === ts.SyntaxKind.TypeKeyword;
        const names: string[] = [];
        let kind: SourceImportKind = 'named';

        if (clause.name) {
          names.push(clause.name.text);
          kind = 'default';
        }

        if (clause.namedBindings) {
          if (ts.isNamespaceImport(clause.namedBindings)) {
            names.push(`* as ${clause.namedBindings.name.text}`);
            kind = 'namespace';
          } else if (ts.isNamedImports(clause.namedBindings)) {
            for (const element of clause.namedBindings.elements) {
              names.push(element.name.text);
            }
            if (!clause.name) {
              kind = 'named';
            }
          }
        }

        imports.push({
          id: nextId(line),
          sourcePath: filePath,
          specifier,
          kind,
          importedNames: names,
          isTypeOnly,
          line,
        });
      }
    } else if (ts.isCallExpression(node)) {
      const firstArg = node.arguments[0];
      if (firstArg && ts.isStringLiteral(firstArg)) {
        const line = getLineNumber(sourceFile, node.getStart(sourceFile));
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          imports.push({
            id: nextId(line),
            sourcePath: filePath,
            specifier: firstArg.text,
            kind: 'dynamic',
            importedNames: [],
            isTypeOnly: false,
            line,
          });
        } else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
          imports.push({
            id: nextId(line),
            sourcePath: filePath,
            specifier: firstArg.text,
            kind: 'commonjs',
            importedNames: [],
            isTypeOnly: false,
            line,
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return imports;
}

export function attachImportResolution(
  raw: RawExtractedImport,
  resolutionStatus: SourceImport['resolutionStatus'],
  resolvedPath: string | null
): SourceImport {
  return {
    ...raw,
    resolutionStatus,
    resolvedPath,
  };
}

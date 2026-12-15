import type { SourceExport } from '@aegus/contracts';
import ts from 'typescript';
import { getLineNumber } from '../parser/typescript-ast-parser.js';

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  if (!ts.canHaveModifiers(node)) {
    return false;
  }
  const mods = ts.getModifiers(node);
  return mods?.some((m) => m.kind === kind) ?? false;
}

/**
 * Extracts named exports, default exports, and re-exports from a TypeScript/JavaScript AST.
 */
export function extractExports(filePath: string, sourceFile: ts.SourceFile): SourceExport[] {
  const exports: SourceExport[] = [];
  let counter = 0;

  const nextId = (name: string, line: number): string => {
    counter += 1;
    return `${filePath}#export:${name}:${String(line)}:${String(counter)}`;
  };

  for (const stmt of sourceFile.statements) {
    const line = getLineNumber(sourceFile, stmt.getStart(sourceFile));

    if (ts.isExportAssignment(stmt)) {
      const localName = ts.isIdentifier(stmt.expression) ? stmt.expression.text : null;
      exports.push({
        id: nextId('default', line),
        sourcePath: filePath,
        name: 'default',
        kind: 'default',
        localName,
        reexportSpecifier: null,
        isTypeOnly: false,
        line,
      });
      continue;
    }

    if (ts.isExportDeclaration(stmt)) {
      const reexportSpecifier =
        stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
          ? stmt.moduleSpecifier.text
          : null;

      if (!stmt.exportClause) {
        exports.push({
          id: nextId('*', line),
          sourcePath: filePath,
          name: '*',
          kind: 'namespace_reexport',
          localName: null,
          reexportSpecifier,
          isTypeOnly: stmt.isTypeOnly,
          line,
        });
      } else if (ts.isNamespaceExport(stmt.exportClause)) {
        const name = stmt.exportClause.name.text;
        exports.push({
          id: nextId(name, line),
          sourcePath: filePath,
          name,
          kind: 'namespace_reexport',
          localName: null,
          reexportSpecifier,
          isTypeOnly: stmt.isTypeOnly,
          line,
        });
      } else if (ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) {
          const exportedName = el.name.text;
          const localName = el.propertyName ? el.propertyName.text : exportedName;
          exports.push({
            id: nextId(exportedName, line),
            sourcePath: filePath,
            name: exportedName,
            kind: reexportSpecifier !== null ? 'reexport' : 'named',
            localName,
            reexportSpecifier,
            isTypeOnly: stmt.isTypeOnly || el.isTypeOnly,
            line,
          });
        }
      }
      continue;
    }

    if (!hasModifier(stmt, ts.SyntaxKind.ExportKeyword)) {
      continue;
    }

    const isDefault = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword);

    if (
      ts.isFunctionDeclaration(stmt) ||
      ts.isClassDeclaration(stmt) ||
      ts.isInterfaceDeclaration(stmt) ||
      ts.isTypeAliasDeclaration(stmt) ||
      ts.isEnumDeclaration(stmt)
    ) {
      const name = isDefault ? 'default' : (stmt.name?.text ?? 'anonymous');
      const localName = stmt.name?.text ?? null;
      exports.push({
        id: nextId(name, line),
        sourcePath: filePath,
        name,
        kind: isDefault ? 'default' : 'named',
        localName,
        reexportSpecifier: null,
        isTypeOnly:
          ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt),
        line,
      });
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          exports.push({
            id: nextId(decl.name.text, line),
            sourcePath: filePath,
            name: decl.name.text,
            kind: 'named',
            localName: decl.name.text,
            reexportSpecifier: null,
            isTypeOnly: false,
            line,
          });
        }
      }
    }
  }

  return exports;
}

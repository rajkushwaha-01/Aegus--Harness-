import type { SourceSymbol, SourceSymbolKind } from '@aegus/contracts';
import ts from 'typescript';
import { getLineNumber } from '../parser/typescript-ast-parser.js';

function extractModifiers(node: ts.Node): string[] {
  if (!ts.canHaveModifiers(node)) {
    return [];
  }
  const mods = ts.getModifiers(node);
  if (!mods) {
    return [];
  }
  return mods.map((m) => ts.tokenToString(m.kind) ?? 'modifier');
}

function buildFunctionSignature(
  name: string,
  node: ts.FunctionLikeDeclaration,
  sourceFile: ts.SourceFile
): string {
  const params = node.parameters.map((p) => p.getText(sourceFile)).join(', ');
  const ret = node.type ? `: ${node.type.getText(sourceFile)}` : '';
  return `${name}(${params})${ret}`;
}

/**
 * Extracts functions, arrow functions, classes, methods, constructors, interfaces,
 * type aliases, enums, variables, and constants from a TypeScript/JavaScript AST.
 */
export function extractSymbols(filePath: string, sourceFile: ts.SourceFile): SourceSymbol[] {
  const symbols: SourceSymbol[] = [];

  const makeId = (name: string, kind: SourceSymbolKind, startLine: number, parent?: string): string =>
    parent
      ? `${filePath}#${parent}.${name}:${kind}:${String(startLine)}`
      : `${filePath}#${name}:${kind}:${String(startLine)}`;

  for (const stmt of sourceFile.statements) {
    const startLine = getLineNumber(sourceFile, stmt.getStart(sourceFile));
    const endLine = getLineNumber(sourceFile, stmt.getEnd());
    const modifiers = extractModifiers(stmt);
    const exported = modifiers.includes('export');

    if (ts.isFunctionDeclaration(stmt)) {
      const name = stmt.name?.text ?? (modifiers.includes('default') ? 'default' : 'anonymous');
      symbols.push({
        id: makeId(name, 'function', startLine),
        name,
        kind: 'function',
        filePath,
        startLine,
        endLine,
        exported,
        parentSymbolId: null,
        modifiers,
        signature: buildFunctionSignature(name, stmt, sourceFile),
      });
      continue;
    }

    if (ts.isClassDeclaration(stmt)) {
      const className = stmt.name?.text ?? (modifiers.includes('default') ? 'default' : 'AnonymousClass');
      const classId = makeId(className, 'class', startLine);
      symbols.push({
        id: classId,
        name: className,
        kind: 'class',
        filePath,
        startLine,
        endLine,
        exported,
        parentSymbolId: null,
        modifiers,
      });

      for (const member of stmt.members) {
        const mStart = getLineNumber(sourceFile, member.getStart(sourceFile));
        const mEnd = getLineNumber(sourceFile, member.getEnd());
        const mMods = extractModifiers(member);

        if (ts.isConstructorDeclaration(member)) {
          symbols.push({
            id: makeId('constructor', 'constructor', mStart, className),
            name: 'constructor',
            kind: 'constructor',
            filePath,
            startLine: mStart,
            endLine: mEnd,
            exported,
            parentSymbolId: classId,
            modifiers: mMods,
            signature: buildFunctionSignature('constructor', member, sourceFile),
          });
        } else if (ts.isMethodDeclaration(member)) {
          const methodName = member.name.getText(sourceFile);
          symbols.push({
            id: makeId(methodName, 'method', mStart, className),
            name: methodName,
            kind: 'method',
            filePath,
            startLine: mStart,
            endLine: mEnd,
            exported,
            parentSymbolId: classId,
            modifiers: mMods,
            signature: buildFunctionSignature(methodName, member, sourceFile),
          });
        }
      }
      continue;
    }

    if (ts.isInterfaceDeclaration(stmt)) {
      const name = stmt.name.text;
      symbols.push({
        id: makeId(name, 'interface', startLine),
        name,
        kind: 'interface',
        filePath,
        startLine,
        endLine,
        exported,
        parentSymbolId: null,
        modifiers,
      });
      continue;
    }

    if (ts.isTypeAliasDeclaration(stmt)) {
      const name = stmt.name.text;
      symbols.push({
        id: makeId(name, 'type_alias', startLine),
        name,
        kind: 'type_alias',
        filePath,
        startLine,
        endLine,
        exported,
        parentSymbolId: null,
        modifiers,
      });
      continue;
    }

    if (ts.isEnumDeclaration(stmt)) {
      const name = stmt.name.text;
      symbols.push({
        id: makeId(name, 'enum', startLine),
        name,
        kind: 'enum',
        filePath,
        startLine,
        endLine,
        exported,
        parentSymbolId: null,
        modifiers,
      });
      continue;
    }

    if (ts.isVariableStatement(stmt)) {
      const isConst = (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0;
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) {
          continue;
        }
        const name = decl.name.text;
        const dStart = getLineNumber(sourceFile, decl.getStart(sourceFile));
        const dEnd = getLineNumber(sourceFile, decl.getEnd());

        if (
          decl.initializer &&
          (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))
        ) {
          const kind: SourceSymbolKind = ts.isArrowFunction(decl.initializer)
            ? 'arrow_function'
            : 'function';
          symbols.push({
            id: makeId(name, kind, dStart),
            name,
            kind,
            filePath,
            startLine: dStart,
            endLine: dEnd,
            exported,
            parentSymbolId: null,
            modifiers,
            signature: buildFunctionSignature(name, decl.initializer, sourceFile),
          });
        } else {
          const kind: SourceSymbolKind = isConst ? 'constant' : 'variable';
          symbols.push({
            id: makeId(name, kind, dStart),
            name,
            kind,
            filePath,
            startLine: dStart,
            endLine: dEnd,
            exported,
            parentSymbolId: null,
            modifiers,
          });
        }
      }
    }
  }

  return symbols;
}

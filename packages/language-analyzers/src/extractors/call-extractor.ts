import type { SourceCall, SourceSymbol } from '@aegus/contracts';
import ts from 'typescript';
import { getLineNumber } from '../parser/typescript-ast-parser.js';

/**
 * Extracts statically identifiable function/method calls inside top-level functions,
 * arrow functions, and class methods.
 */
export function extractCalls(
  filePath: string,
  sourceFile: ts.SourceFile,
  symbols: readonly SourceSymbol[]
): SourceCall[] {
  const calls: SourceCall[] = [];
  let counter = 0;

  const symbolsByName = new Map<string, SourceSymbol[]>();
  for (const sym of symbols) {
    const list = symbolsByName.get(sym.name) ?? [];
    list.push(sym);
    symbolsByName.set(sym.name, list);
  }

  const findEnclosingSymbol = (line: number): SourceSymbol | undefined => {
    let best: SourceSymbol | undefined;
    for (const sym of symbols) {
      if (
        (sym.kind === 'function' ||
          sym.kind === 'arrow_function' ||
          sym.kind === 'method' ||
          sym.kind === 'constructor' ||
          sym.kind === 'react_component' ||
          sym.kind === 'react_hook') &&
        line >= sym.startLine &&
        line <= sym.endLine
      ) {
        if (!best || sym.endLine - sym.startLine < best.endLine - best.startLine) {
          best = sym;
        }
      }
    }
    return best;
  };

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const line = getLineNumber(sourceFile, node.getStart(sourceFile));
      const caller = findEnclosingSymbol(line);

      if (caller) {
        let calleeName: string | null = null;
        if (ts.isIdentifier(node.expression)) {
          calleeName = node.expression.text;
        } else if (ts.isPropertyAccessExpression(node.expression)) {
          calleeName = node.expression.name.text;
        }

        if (calleeName !== null) {
          const matches = symbolsByName.get(calleeName) ?? [];
          let resolutionStatus: SourceCall['resolutionStatus'] = 'unresolved';
          let calleeSymbolId: string | null = null;

          if (matches.length === 1 && matches[0]) {
            resolutionStatus = 'resolved';
            calleeSymbolId = matches[0].id;
          } else if (matches.length > 1) {
            resolutionStatus = 'ambiguous';
          }

          counter += 1;
          calls.push({
            id: `${filePath}#call:${String(line)}:${String(counter)}`,
            callerSymbolId: caller.id,
            calleeName,
            calleeSymbolId,
            filePath,
            line,
            resolutionStatus,
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return calls;
}

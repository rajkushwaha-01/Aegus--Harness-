import type { SourceImport, SourceSymbol } from '@aegus/contracts';
import ts from 'typescript';
import { getLineNumber } from '../parser/typescript-ast-parser.js';

export interface ReactAnalysisResult {
  readonly symbols: SourceSymbol[];
  readonly jsxUsed: boolean;
  readonly hookCalls: string[];
}

const BUILTIN_REACT_HOOKS = new Set([
  'useState',
  'useEffect',
  'useContext',
  'useReducer',
  'useCallback',
  'useMemo',
  'useRef',
  'useImperativeHandle',
  'useLayoutEffect',
  'useDebugValue',
  'useDeferredValue',
  'useTransition',
  'useId',
  'useSyncExternalStore',
  'useInsertionEffect',
]);

function isHookName(name: string): boolean {
  return BUILTIN_REACT_HOOKS.has(name) || /^use[A-Z]/.test(name);
}

/**
 * Conservatively identifies React function/class components, custom hooks, JSX usage, and hook calls
 * using AST evidence rather than blind naming heuristics.
 */
export function analyzeReactPatterns(
  extension: string,
  sourceFile: ts.SourceFile,
  imports: readonly SourceImport[],
  symbols: readonly SourceSymbol[]
): ReactAnalysisResult {
  const hasReactImport = imports.some(
    (imp) => imp.specifier === 'react' || imp.specifier.startsWith('react/')
  );
  const isJsxFile = extension === '.tsx' || extension === '.jsx';

  let jsxUsed = false;
  const hookCallLines: Array<{ name: string; line: number }> = [];
  const jsxLines: number[] = [];
  const reactClassNames = new Set<string>();

  function visit(node: ts.Node): void {
    if (
      ts.isJsxElement(node) ||
      ts.isJsxSelfClosingElement(node) ||
      ts.isJsxFragment(node)
    ) {
      jsxUsed = true;
      jsxLines.push(getLineNumber(sourceFile, node.getStart(sourceFile)));
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      if (isHookName(name)) {
        hookCallLines.push({
          name,
          line: getLineNumber(sourceFile, node.getStart(sourceFile)),
        });
      }
    } else if (ts.isClassDeclaration(node) && node.name && node.heritageClauses) {
      for (const clause of node.heritageClauses) {
        if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
          for (const type of clause.types) {
            const text = type.expression.getText(sourceFile);
            if (
              text === 'Component' ||
              text === 'PureComponent' ||
              text === 'React.Component' ||
              text === 'React.PureComponent'
            ) {
              reactClassNames.add(node.name.text);
            }
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  const uniqueHookCalls = [...new Set(hookCallLines.map((h) => h.name))].sort();

  const refinedSymbols = symbols.map((sym): SourceSymbol => {
    const hasJsxInBody = jsxLines.some((line) => line >= sym.startLine && line <= sym.endLine);
    const hooksInBody = hookCallLines.filter(
      (h) => h.line >= sym.startLine && h.line <= sym.endLine
    );

    if (
      sym.kind === 'class' &&
      reactClassNames.has(sym.name) &&
      (hasReactImport || hasJsxInBody)
    ) {
      const evidence = ['Extends React Component/PureComponent'];
      if (hasReactImport) {
        evidence.push('Imports react');
      }
      if (hasJsxInBody) {
        evidence.push('Renders JSX elements');
      }
      return {
        ...sym,
        kind: 'react_component',
        reactConfidence: Math.min(0.95, 0.55 + evidence.length * 0.13),
        reactEvidence: evidence,
      };
    }

    if (sym.kind === 'function' || sym.kind === 'arrow_function') {
      // Custom hook: starts with use[A-Z] AND calls at least one hook
      if (/^use[A-Z]/.test(sym.name) && hooksInBody.length > 0) {
        const evidence = [
          `Hook naming convention (${sym.name})`,
          `Calls React hook(s): ${[...new Set(hooksInBody.map((h) => h.name))].join(', ')}`,
        ];
        if (hasReactImport) {
          evidence.push('Imports react');
        }
        return {
          ...sym,
          kind: 'react_hook',
          reactConfidence: hasReactImport ? 0.9 : 0.78,
          reactEvidence: evidence,
        };
      }

      // Function component: PascalCase AND renders JSX AND has React import or .tsx/.jsx or hook calls
      if (
        /^[A-Z]/.test(sym.name) &&
        hasJsxInBody &&
        (hasReactImport || isJsxFile || hooksInBody.length > 0)
      ) {
        const evidence = [`PascalCase component name (${sym.name})`, 'Returns/contains JSX'];
        if (hasReactImport) {
          evidence.push('Imports react');
        }
        if (isJsxFile) {
          evidence.push(`Defined in ${extension} file`);
        }
        if (hooksInBody.length > 0) {
          evidence.push(`Calls hook(s): ${[...new Set(hooksInBody.map((h) => h.name))].join(', ')}`);
        }
        return {
          ...sym,
          kind: 'react_component',
          reactConfidence: Math.min(0.95, 0.45 + evidence.length * 0.12),
          reactEvidence: evidence,
        };
      }
    }

    return sym;
  });

  return {
    symbols: refinedSymbols,
    jsxUsed,
    hookCalls: uniqueHookCalls,
  };
}

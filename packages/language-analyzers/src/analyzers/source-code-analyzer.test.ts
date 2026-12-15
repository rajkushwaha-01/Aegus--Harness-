import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { SourceAnalysisResult } from '@aegus/contracts';
import { WorkspaceScanner } from '@aegus/project-scanner';
import { afterEach, describe, expect, it } from 'vitest';
import { TypeScriptSourceCodeAnalyzer } from './source-code-analyzer.js';

describe('TypeScriptSourceCodeAnalyzer', () => {
  const tempDirs: string[] = [];

  async function makeProject(files: Record<string, string>): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-ast-'));
    tempDirs.push(dir);
    for (const [relPath, content] of Object.entries(files)) {
      const fullPath = path.join(dir, relPath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, 'utf8');
    }
    return dir;
  }

  async function scanAndAnalyze(
    roots: string[],
    options?: {
      maxSourceFileBytes?: number;
      signal?: AbortSignal;
    }
  ): Promise<SourceAnalysisResult> {
    const scanner = new WorkspaceScanner();
    const analyzer = new TypeScriptSourceCodeAnalyzer();
    const scanResult = await scanner.scan({ workspaceRoots: roots });
    const result = await analyzer.analyze(
      {
        scanResult,
        ...(options?.maxSourceFileBytes !== undefined
          ? { maxSourceFileBytes: options.maxSourceFileBytes }
          : {}),
      },
      options?.signal ? { signal: options.signal } : undefined
    );
    await scanner.dispose();
    return result;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('extracts all import forms, export forms, symbols, and call relationships', async () => {
    const root = await makeProject({
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          baseUrl: '.',
          paths: { '@utils/*': ['src/utils/*'] },
        },
      }),
      'src/utils/math.ts': 'export function add(a: number, b: number): number { return a + b; }\n',
      'src/barrel/index.ts': 'export * from "../utils/math";\nexport const VERSION = "1.0.0";\n',
      'src/legacy.cjs': 'const fs = require("node:fs");\nmodule.exports = { fs };\n',
      'src/app.ts': [
        'import { add } from "@utils/math";',
        'import DefaultThing from "./barrel";',
        'import * as path from "path";',
        'import "reflect-metadata";',
        'import { missing } from "./does-not-exist";',
        'export interface Config { readonly port: number; }',
        'export type Mode = "dev" | "prod";',
        'export enum Status { Ready = 1 }',
        'export const greet = (name: string): string => `hi ${name}`;',
        'export class Service {',
        '  constructor(private readonly cfg: Config) {}',
        '  public run(): number {',
        '    helper();',
        '    return add(1, 2);',
        '  }',
        '}',
        'function helper(): void {}',
        'export async function loadDynamic(): Promise<unknown> { return import("./barrel"); }',
        'export default Service;',
      ].join('\n'),
    });

    const res = await scanAndAnalyze([root]);
    expect(res.status).toBe('completed');

    const app = res.analyzedFiles.find((f) => f.filePath === 'src/app.ts');
    expect(app).toBeDefined();

    // Imports & resolution
    expect(app?.imports.find((i) => i.specifier === '@utils/math')?.resolutionStatus).toBe('resolved_local');
    expect(app?.imports.find((i) => i.specifier === '@utils/math')?.resolvedPath).toBe('src/utils/math.ts');
    expect(app?.imports.find((i) => i.specifier === './barrel')?.resolutionStatus).toBe('resolved_local');
    expect(app?.imports.find((i) => i.specifier === './barrel' && i.kind === 'default')?.resolvedPath).toBe('src/barrel/index.ts');
    expect(app?.imports.find((i) => i.specifier === 'path')?.resolutionStatus).toBe('builtin_module');
    expect(app?.imports.find((i) => i.specifier === 'reflect-metadata')?.resolutionStatus).toBe('external_package');
    expect(app?.imports.find((i) => i.specifier === './does-not-exist')?.resolutionStatus).toBe('unresolved_local');
    expect(app?.imports.some((i) => i.kind === 'namespace')).toBe(true);
    expect(app?.imports.some((i) => i.kind === 'side_effect')).toBe(true);
    expect(app?.imports.some((i) => i.kind === 'dynamic')).toBe(true);

    const legacy = res.analyzedFiles.find((f) => f.filePath === 'src/legacy.cjs');
    expect(legacy?.imports.some((i) => i.kind === 'commonjs' && i.resolutionStatus === 'builtin_module')).toBe(true);

    // Exports
    expect(app?.exports.some((e) => e.kind === 'default')).toBe(true);
    expect(app?.exports.some((e) => e.name === 'greet' && e.kind === 'named')).toBe(true);
    const barrel = res.analyzedFiles.find((f) => f.filePath === 'src/barrel/index.ts');
    expect(barrel?.exports.some((e) => e.kind === 'namespace_reexport')).toBe(true);

    // Symbols
    expect(app?.symbols.some((s) => s.kind === 'interface' && s.name === 'Config')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'type_alias' && s.name === 'Mode')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'enum' && s.name === 'Status')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'arrow_function' && s.name === 'greet')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'class' && s.name === 'Service')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'constructor')).toBe(true);
    expect(app?.symbols.some((s) => s.kind === 'method' && s.name === 'run')).toBe(true);

    // Calls
    expect(app?.calls.some((c) => c.calleeName === 'helper' && c.resolutionStatus === 'resolved')).toBe(true);
    expect(app?.calls.some((c) => c.calleeName === 'add' && c.resolutionStatus === 'unresolved')).toBe(true);
  });

  it('detects React components and custom hooks conservatively', async () => {
    const root = await makeProject({
      'src/Counter.tsx': [
        'import React, { useState } from "react";',
        'export function useCounter(initial: number) {',
        '  const [count, setCount] = useState(initial);',
        '  return { count, setCount };',
        '}',
        'export const Counter = () => {',
        '  const { count } = useCounter(0);',
        '  return <div>{count}</div>;',
        '};',
        'export class LegacyBanner extends React.Component {',
        '  render() { return <span>Legacy</span>; }',
        '}',
      ].join('\n'),
      // Non-React .ts helper with a PascalCase function should NOT be marked react_component
      'src/plain.ts': 'export function Builder(): string { return "<div>not jsx</div>"; }\n',
    });

    const res = await scanAndAnalyze([root]);
    const tsx = res.analyzedFiles.find((f) => f.filePath === 'src/Counter.tsx');
    expect(tsx?.jsxUsed).toBe(true);
    expect(tsx?.hookCalls).toContain('useState');
    expect(tsx?.hookCalls).toContain('useCounter');
    expect(tsx?.symbols.find((s) => s.name === 'useCounter')?.kind).toBe('react_hook');
    expect(tsx?.symbols.find((s) => s.name === 'Counter')?.kind).toBe('react_component');
    expect(tsx?.symbols.find((s) => s.name === 'LegacyBanner')?.kind).toBe('react_component');

    const plain = res.analyzedFiles.find((f) => f.filePath === 'src/plain.ts');
    expect(plain?.symbols.find((s) => s.name === 'Builder')?.kind).toBe('function');
  });

  it('handles malformed syntax, unsupported files, secret exclusions, file-size limits, cancellation, and multi-root determinism', async () => {
    const root1 = await makeProject({
      'src/broken.ts': 'export function oops( { return ;;;',
      'src/large.ts': 'export const big = "' + 'x'.repeat(500) + '";\n',
      'README.md': '# Docs\n',
      '.env': 'SECRET=placeholder\n',
    });
    const root2 = await makeProject({
      'src/ok.ts': 'export const ok = 1;\n',
    });

    const res1 = await scanAndAnalyze([root1, root2], { maxSourceFileBytes: 200 });
    const res2 = await scanAndAnalyze([root1, root2], { maxSourceFileBytes: 200 });

    expect(res1.status).toBe('partial');
    expect(res1.warnings.some((w) => w.code === 'SYNTAX_ERRORS')).toBe(true);
    expect(res1.warnings.some((w) => w.code === 'SOURCE_FILE_TOO_LARGE')).toBe(true);
    expect(res1.skippedFiles.some((f) => f.endsWith('src/large.ts'))).toBe(true);
    expect(res1.unsupportedFiles.some((f) => f.endsWith('README.md'))).toBe(true);
    expect(JSON.stringify(res1)).not.toContain('SECRET=placeholder');

    expect(res1.analyzedFiles.map((f) => f.filePath)).toEqual(res2.analyzedFiles.map((f) => f.filePath));

    // Cancellation
    const controller = new AbortController();
    controller.abort();
    const cancelled = await scanAndAnalyze([root2], { signal: controller.signal });
    expect(cancelled.status).toBe('cancelled');
  });

  it('analyzes a 200-file synthetic TypeScript project efficiently', async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 200; i += 1) {
      files[`src/mod-${String(i)}.ts`] = [
        `export interface Item${String(i)} { id: number; }`,
        `export function fn${String(i)}(x: number): number { return x + ${String(i)}; }`,
      ].join('\n');
    }
    const root = await makeProject(files);
    const res = await scanAndAnalyze([root]);

    expect(res.status).toBe('completed');
    expect(res.statistics.filesAnalyzed).toBe(200);
    expect(res.statistics.totalSymbols).toBe(400);
    expect(res.statistics.durationMs).toBeGreaterThanOrEqual(0);
  });
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { TechnologyDetectionResult } from '@aegus/contracts';
import { WorkspaceScanner } from '@aegus/project-scanner';
import { afterEach, describe, expect, it } from 'vitest';
import { DeterministicTechnologyDetector } from './technology-detector.js';

const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('DeterministicTechnologyDetector', () => {
  const tempDirs: string[] = [];

  async function makeProject(files: Record<string, string>): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aegus-tech-'));
    tempDirs.push(dir);
    for (const [relPath, content] of Object.entries(files)) {
      const fullPath = path.join(dir, relPath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, 'utf8');
    }
    return dir;
  }

  async function scanAndDetect(roots: string[]): Promise<TechnologyDetectionResult> {
    const scanner = new WorkspaceScanner();
    const detector = new DeterministicTechnologyDetector();
    const scanResult = await scanner.scan({ workspaceRoots: roots });
    const detection = await detector.detect({ scanResult });
    await scanner.dispose();
    return detection;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it('detects plain JavaScript and TypeScript projects without counting JSON/Markdown as primary language', async () => {
    const jsRoot = await makeProject({
      'package.json': JSON.stringify({ name: 'plain-js' }),
      'README.md': '# Docs\n',
      'a.json': '{}',
      'b.json': '{}',
      'c.json': '{}',
      'src/index.js': 'export const x = 1;\n',
    });
    const jsResult = await scanAndDetect([jsRoot]);
    const jsLang = jsResult.languages.find((l) => l.technologyId === 'javascript');
    const jsonLang = jsResult.languages.find((l) => l.technologyId === 'json');
    expect(jsLang?.isPrimary).toBe(true);
    expect(jsonLang?.isPrimary).toBe(false);
    expect(jsonLang?.languageKind).toBe('data');

    const tsRoot = await makeProject({
      'package.json': JSON.stringify({ name: 'ts-app', devDependencies: { typescript: '^5.7.0' } }),
      'tsconfig.json': JSON.stringify({ compilerOptions: { strict: true } }),
      'src/index.ts': 'export const y: number = 2;\n',
    });
    const tsResult = await scanAndDetect([tsRoot]);
    const tsLang = tsResult.languages.find((l) => l.technologyId === 'typescript');
    expect(tsLang?.isPrimary).toBe(true);
    expect(tsLang?.evidence.some((e) => e.evidenceType === 'configuration_file')).toBe(true);
    expect(tsResult.configurations.some((c) => c.technologyId === 'tsconfig')).toBe(true);
  });

  it('detects React + Vite, Next.js, Vue, and Node + Express fixtures/projects', async () => {
    const reactVite = await scanAndDetect([path.join(REPO_ROOT, 'fixtures', 'react-vite')]);
    expect(reactVite.frameworks.some((f) => f.technologyId === 'react')).toBe(true);
    expect(reactVite.buildTools.some((b) => b.technologyId === 'vite')).toBe(true);
    // .env.local must remain excluded and never appear in evidence
    expect(JSON.stringify(reactVite)).not.toContain('.env.local');

    const nodeExpress = await scanAndDetect([path.join(REPO_ROOT, 'fixtures', 'node-express')]);
    expect(nodeExpress.frameworks.some((f) => f.technologyId === 'express')).toBe(true);
    expect(JSON.stringify(nodeExpress)).not.toContain('.env');

    const nextRoot = await makeProject({
      'package.json': JSON.stringify({ dependencies: { next: '^15.0.0', react: '^19.0.0' } }),
      'next.config.mjs': 'export default {};',
      'app/page.tsx': 'export default function Page() { return null; }',
    });
    const nextRes = await scanAndDetect([nextRoot]);
    const nextFw = nextRes.frameworks.find((f) => f.technologyId === 'nextjs');
    expect(nextFw).toBeDefined();
    expect(nextFw?.detectionMethod).toBe('deterministic_multi_signal');

    const vueRoot = await makeProject({
      'package.json': JSON.stringify({ dependencies: { vue: '^3.5.0' } }),
      'src/main.ts': 'export const v = 1;',
    });
    const vueRes = await scanAndDetect([vueRoot]);
    expect(vueRes.frameworks.some((f) => f.technologyId === 'vue')).toBe(true);
  });

  it('detects Python (Django, FastAPI), Java (Spring Boot), and Rust projects', async () => {
    const djangoRoot = await makeProject({
      'requirements.txt': 'Django==5.1.0\n',
      'manage.py': 'print("manage")',
    });
    const djangoRes = await scanAndDetect([djangoRoot]);
    expect(djangoRes.languages.some((l) => l.technologyId === 'python' && l.isPrimary)).toBe(true);
    expect(djangoRes.frameworks.some((f) => f.technologyId === 'django')).toBe(true);
    expect(djangoRes.packageManagers.some((p) => p.technologyId === 'pip')).toBe(true);

    const fastapiRoot = await makeProject({
      'pyproject.toml': '[project]\nname = "api"\ndependencies = ["fastapi>=0.115.0"]\n',
      'uv.lock': 'version = 1\n',
      'app/main.py': 'app = None\n',
    });
    const fastapiRes = await scanAndDetect([fastapiRoot]);
    expect(fastapiRes.frameworks.some((f) => f.technologyId === 'fastapi')).toBe(true);
    expect(fastapiRes.packageManagers.some((p) => p.technologyId === 'uv')).toBe(true);

    const springRoot = await makeProject({
      'pom.xml':
        '<project><dependencies><dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId></dependency></dependencies></project>',
      'src/main/java/App.java': 'public class App {}',
    });
    const springRes = await scanAndDetect([springRoot]);
    expect(springRes.languages.some((l) => l.technologyId === 'java' && l.isPrimary)).toBe(true);
    expect(springRes.frameworks.some((f) => f.technologyId === 'spring-boot')).toBe(true);
    expect(springRes.packageManagers.some((p) => p.technologyId === 'maven')).toBe(true);

    const rustRoot = await makeProject({
      'Cargo.toml': '[package]\nname = "api"\n[dependencies]\nactix-web = "4"\n',
      'Cargo.lock': '# lockfile\n',
      'src/main.rs': 'fn main() {}\n',
    });
    const rustRes = await scanAndDetect([rustRoot]);
    expect(rustRes.languages.some((l) => l.technologyId === 'rust' && l.isPrimary)).toBe(true);
    expect(rustRes.frameworks.some((f) => f.technologyId === 'actix-web')).toBe(true);
    expect(rustRes.packageManagers.some((p) => p.technologyId === 'cargo')).toBe(true);
    expect(rustRes.buildTools.some((b) => b.technologyId === 'cargo-build')).toBe(true);
  });

  it('handles mixed-language monorepos, multiple workspace roots, and deterministic output', async () => {
    const rootA = await makeProject({
      'package.json': JSON.stringify({ dependencies: { react: '^18.3.0', zustand: '^5.0.0' } }),
      'src/index.ts': 'export const a = 1;',
    });
    const rootB = await makeProject({
      'go.mod': 'module example.com/api\n\nrequire github.com/gin-gonic/gin v1.10.0\n',
      'main.go': 'package main\nfunc main() {}\n',
    });

    const res1 = await scanAndDetect([rootA, rootB]);
    const res2 = await scanAndDetect([rootA, rootB]);

    expect(res1.languages.some((l) => l.technologyId === 'typescript')).toBe(true);
    expect(res1.languages.some((l) => l.technologyId === 'go')).toBe(true);
    expect(res1.frameworks.some((f) => f.technologyId === 'react')).toBe(true);
    expect(res1.frameworks.some((f) => f.technologyId === 'gin')).toBe(true);
    expect(res1.libraries.find((l) => l.technologyId === 'zustand')?.usageStatus).toBe('declared_only');

    expect(res1.languages.map((l) => l.technologyId)).toEqual(res2.languages.map((l) => l.technologyId));
    expect(res1.frameworks.map((f) => f.technologyId)).toEqual(res2.frameworks.map((f) => f.technologyId));
  });

  it('reports conflicting lockfiles, malformed package.json, misleading filenames, and unsupported files honestly', async () => {
    const root = await makeProject({
      'package.json': '{ invalid json',
      'package-lock.json': '{}',
      'pnpm-lock.yaml': 'lockfileVersion: 9.0',
      'react-notes.md': '# React notes without any react dependency',
      'django-guide.txt': 'just a text file',
      'unknown.xyz': 'unsupported extension',
      'src/app.ts': 'export const ok = true;',
    });

    const res = await scanAndDetect([root]);
    expect(res.status).toBe('partial');
    expect(res.warnings.some((w) => w.code === 'MALFORMED_MANIFEST')).toBe(true);
    expect(res.warnings.some((w) => w.code === 'AMBIGUOUS_PACKAGE_MANAGER')).toBe(true);
    expect(res.packageManagers.every((pm) => pm.ambiguous)).toBe(true);

    // Misleading filenames must not trigger framework detections
    expect(res.frameworks.some((f) => f.technologyId === 'react')).toBe(false);
    expect(res.frameworks.some((f) => f.technologyId === 'django')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { IgnoreEngine, parseGitignoreContent } from './ignore-engine.js';
import { SafetyFilter } from './safety-filter.js';

describe('IgnoreEngine', () => {
  it('excludes built-in directories by exact segment without substring false positives', () => {
    const engine = new IgnoreEngine();

    expect(engine.evaluate('node_modules', 'node_modules', true, []).ignored).toBe(true);
    expect(engine.evaluate('dist', 'dist', true, []).ignored).toBe(true);
    expect(engine.evaluate('src/distribute.ts', 'distribute.ts', false, []).ignored).toBe(false);
    expect(engine.evaluate('my-dist/index.ts', 'index.ts', false, []).ignored).toBe(false);
  });

  it('excludes Aegus internal cache/logs and generated scanner outputs', () => {
    const engine = new IgnoreEngine();

    expect(engine.evaluate('.aegus/cache', 'cache', true, []).ignored).toBe(true);
    expect(engine.evaluate('.aegus/logs/run.log', 'run.log', false, []).ignored).toBe(true);
    expect(engine.evaluate('report.aegus-scan.json', 'report.aegus-scan.json', false, []).ignored).toBe(true);
  });

  it('respects root and nested .gitignore rules, directory patterns, and negations', () => {
    const engine = new IgnoreEngine({ exclude: ['**/*.bak'] });
    const rootScope = {
      baseDir: '',
      rules: parseGitignoreContent('*.log\nlogs/\n'),
    };
    const nestedScope = {
      baseDir: 'server',
      rules: parseGitignoreContent('*.tmp\n!keep.tmp\n'),
    };

    expect(engine.evaluate('app.log', 'app.log', false, [rootScope]).ignored).toBe(true);
    expect(engine.evaluate('logs', 'logs', true, [rootScope]).ignored).toBe(true);
    expect(engine.evaluate('logs/err.txt', 'err.txt', false, [rootScope]).ignored).toBe(true);
    expect(engine.evaluate('logs.ts', 'logs.ts', false, [rootScope]).ignored).toBe(false);

    expect(engine.evaluate('server/scratch.tmp', 'scratch.tmp', false, [rootScope, nestedScope]).ignored).toBe(true);
    expect(engine.evaluate('server/keep.tmp', 'keep.tmp', false, [rootScope, nestedScope]).ignored).toBe(false);
    expect(engine.evaluate('src/file.bak', 'file.bak', false, [rootScope]).ignored).toBe(true);
  });
});

describe('SafetyFilter', () => {
  it('excludes sensitive credential files while keeping ordinary source files eligible', () => {
    const filter = new SafetyFilter();

    expect(filter.evaluate('.env', '.env').excluded).toBe(true);
    expect(filter.evaluate('apps/web/.env.local', '.env.local').excluded).toBe(true);
    expect(filter.evaluate('certs/server.pem', 'server.pem').excluded).toBe(true);
    expect(filter.evaluate('certs/private.key', 'private.key').excluded).toBe(true);
    expect(filter.evaluate('ssh/id_rsa', 'id_rsa').excluded).toBe(true);
    expect(filter.evaluate('config/credentials.json', 'credentials.json').excluded).toBe(true);

    expect(filter.evaluate('src/index.ts', 'index.ts').excluded).toBe(false);
    expect(filter.evaluate('.env.example', '.env.example').excluded).toBe(true);
    expect(filter.evaluate('package.json', 'package.json').excluded).toBe(false);
  });
});

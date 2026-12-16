import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@aegus/contracts': resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@aegus/telemetry': resolve(__dirname, 'packages/telemetry/src/index.ts'),
      '@aegus/core': resolve(__dirname, 'packages/core/src/index.ts'),
      '@aegus/project-scanner': resolve(__dirname, 'packages/project-scanner/src/index.ts'),
      '@aegus/language-analyzers': resolve(__dirname, 'packages/language-analyzers/src/index.ts'),
      '@aegus/project-graph': resolve(__dirname, 'packages/project-graph/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
});

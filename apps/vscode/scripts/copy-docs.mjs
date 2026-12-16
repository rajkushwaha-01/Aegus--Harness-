import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vscodeAppDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(vscodeAppDir, '..', '..');

const sourceDocsDir = path.join(repoRoot, 'docs', 'architecture');
const targetDocsDir = path.join(vscodeAppDir, 'dist', 'docs', 'architecture');

const requiredDocs = [
  'system-overview.md',
  'workspace-scanner.md',
  'core-lifecycle.md',
];

fs.mkdirSync(targetDocsDir, { recursive: true });

for (const fileName of requiredDocs) {
  const src = path.join(sourceDocsDir, fileName);
  const dest = path.join(targetDocsDir, fileName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required architecture documentation: ${src}`);
  }
  fs.copyFileSync(src, dest);
}

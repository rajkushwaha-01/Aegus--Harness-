import { describe, expect, it } from 'vitest';
import { calculateHeuristicConfidence, inferDetectionMethod } from './confidence-calculator.js';

describe('calculateHeuristicConfidence', () => {
  it('assigns lower confidence to a single manifest dependency than multiple independent evidence sources', () => {
    const single = calculateHeuristicConfidence([
      {
        sourcePath: 'package.json',
        evidenceType: 'manifest_dependency',
        description: 'Declared next',
        observedValue: 'next@^15.0.0',
      },
    ]);

    const multi = calculateHeuristicConfidence([
      {
        sourcePath: 'package.json',
        evidenceType: 'manifest_dependency',
        description: 'Declared next',
        observedValue: 'next@^15.0.0',
      },
      {
        sourcePath: 'next.config.mjs',
        evidenceType: 'configuration_file',
        description: 'Next.js config',
        observedValue: 'next.config.mjs',
      },
    ]);

    expect(single).toBe(0.45);
    expect(multi).toBeGreaterThan(single);
    expect(multi).toBeLessThanOrEqual(0.98);
    expect(inferDetectionMethod([
      {
        sourcePath: 'package.json',
        evidenceType: 'manifest_dependency',
        description: 'a',
        observedValue: 'a',
      },
      {
        sourcePath: 'next.config.mjs',
        evidenceType: 'configuration_file',
        description: 'b',
        observedValue: 'b',
      },
    ])).toBe('deterministic_multi_signal');
  });
});

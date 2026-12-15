import type { DetectionEvidence, TechnologyCategory } from '@aegus/contracts';
import type { EvidenceCollector } from '../evidence/evidence-collector.js';
import type { DetectionContext, TechnologyRule } from '../types/internal-types.js';
import { matchesAnyPattern, matchesExactFileName } from '../utils/file-matchers.js';
import { LANGUAGE_RULES, TECHNOLOGY_RULES } from './detection-rules.js';

/**
 * Registry-driven evaluator for declarative technology rules.
 */
export class TechnologyRegistry {
  public readonly languageRules = LANGUAGE_RULES;
  public readonly technologyRules = TECHNOLOGY_RULES;

  /**
   * Evaluates all rules for a given category against the scanned files and parsed manifests.
   */
  public evaluateCategory(
    category: Exclude<TechnologyCategory, 'language'>,
    context: DetectionContext,
    collector: EvidenceCollector
  ): void {
    const rules = this.technologyRules.filter((r) => r.category === category);
    for (const rule of rules) {
      this.evaluateRule(rule, context, collector);
    }
  }

  private evaluateRule(
    rule: TechnologyRule,
    context: DetectionContext,
    collector: EvidenceCollector
  ): void {
    // 1. Lockfiles and Configuration files
    for (const file of context.files) {
      if (file.status !== 'analyzed') {
        continue;
      }

      if (rule.lockfiles?.some((lf) => matchesExactFileName(file, lf))) {
        collector.add({
          ruleId: rule.id,
          displayName: rule.displayName,
          category: rule.category,
          ecosystem: rule.ecosystem,
          evidence: {
            sourcePath: file.relativePath,
            evidenceType: 'lockfile',
            description: `Detected lockfile "${file.name}" for ${rule.displayName}`,
            observedValue: file.name,
          },
        });
      }

      const matchedConfigExact = rule.configFiles?.some((cf) => matchesExactFileName(file, cf)) ?? false;
      const matchedConfigPattern =
        rule.configPatterns ? matchesAnyPattern(file, rule.configPatterns) : false;

      if (matchedConfigExact || matchedConfigPattern) {
        collector.add({
          ruleId: rule.id,
          displayName: rule.displayName,
          category: rule.category,
          ecosystem: rule.ecosystem,
          evidence: {
            sourcePath: file.relativePath,
            evidenceType: 'configuration_file',
            description: `Detected configuration file "${file.name}" for ${rule.displayName}`,
            observedValue: file.name,
          },
        });
      }
    }

    // 2. JavaScript package.json dependencies & packageManager field
    if (rule.manifestEcosystems?.includes('javascript') && rule.dependencies) {
      for (const pkg of context.packageJsons) {
        for (const depName of rule.dependencies) {
          const prodVer = pkg.dependencies.get(depName);
          if (prodVer !== undefined) {
            collector.add({
              ruleId: rule.id,
              displayName: rule.displayName,
              category: rule.category,
              ecosystem: rule.ecosystem,
              evidence: this.createDependencyEvidence(
                pkg.filePath,
                'manifest_dependency',
                depName,
                prodVer
              ),
            });
          }

          const devVer = pkg.devDependencies.get(depName);
          if (devVer !== undefined) {
            collector.add({
              ruleId: rule.id,
              displayName: rule.displayName,
              category: rule.category,
              ecosystem: rule.ecosystem,
              evidence: this.createDependencyEvidence(
                pkg.filePath,
                'dev_dependency',
                depName,
                devVer
              ),
            });
          }

          const peerVer = pkg.peerDependencies.get(depName);
          if (peerVer !== undefined) {
            collector.add({
              ruleId: rule.id,
              displayName: rule.displayName,
              category: rule.category,
              ecosystem: rule.ecosystem,
              evidence: this.createDependencyEvidence(
                pkg.filePath,
                'manifest_dependency',
                depName,
                peerVer
              ),
            });
          }
        }
      }
    }

    // 3. Other ecosystem manifests (Python, Java, Rust, PHP, Ruby, .NET, Go)
    if (rule.dependencies && rule.manifestEcosystems) {
      for (const manifest of context.otherManifests) {
        if (!rule.manifestEcosystems.includes(manifest.ecosystem)) {
          continue;
        }
        for (const depName of rule.dependencies) {
          if (manifest.dependencies.has(depName.toLowerCase())) {
            collector.add({
              ruleId: rule.id,
              displayName: rule.displayName,
              category: rule.category,
              ecosystem: rule.ecosystem,
              evidence: {
                sourcePath: manifest.filePath,
                evidenceType: 'manifest_dependency',
                description: `Declared dependency "${depName}" in ${manifest.filePath}`,
                observedValue: depName,
              },
            });
          }
        }
      }
    }
  }

  private createDependencyEvidence(
    sourcePath: string,
    evidenceType: 'manifest_dependency' | 'dev_dependency',
    depName: string,
    version: string
  ): DetectionEvidence {
    return {
      sourcePath,
      evidenceType,
      description: `Declared ${evidenceType === 'dev_dependency' ? 'devDependency' : 'dependency'} "${depName}" (${version})`,
      observedValue: `${depName}@${version}`,
    };
  }
}

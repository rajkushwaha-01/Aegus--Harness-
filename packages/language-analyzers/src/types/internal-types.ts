import type {
  DetectionEvidence,
  LanguageKind,
  ScannedFile,
  TechnologyCategory,
  TechnologyDetectionWarning,
} from '@aegus/contracts';

export interface ParsedPackageJson {
  readonly filePath: string;
  readonly name?: string;
  readonly packageManagerField?: string;
  readonly dependencies: ReadonlyMap<string, string>;
  readonly devDependencies: ReadonlyMap<string, string>;
  readonly peerDependencies: ReadonlyMap<string, string>;
}

export interface ParsedDependencyManifest {
  readonly filePath: string;
  readonly ecosystem: 'python' | 'java' | 'rust' | 'php' | 'ruby' | 'dotnet' | 'go';
  readonly dependencies: ReadonlySet<string>;
}

export interface TechnologySignalMatch {
  readonly ruleId: string;
  readonly displayName: string;
  readonly category: TechnologyCategory;
  readonly ecosystem: string;
  readonly evidence: DetectionEvidence;
}

export interface LanguageRule {
  readonly id: string;
  readonly displayName: string;
  readonly ecosystem: string;
  readonly languageKind: LanguageKind;
  readonly extensions: readonly string[];
  readonly exactFilenames?: readonly string[];
}

export interface TechnologyRule {
  readonly id: string;
  readonly displayName: string;
  readonly category: Exclude<TechnologyCategory, 'language'>;
  readonly ecosystem: string;
  readonly description: string;
  readonly manifestEcosystems?: readonly ('javascript' | 'python' | 'java' | 'rust' | 'php' | 'ruby' | 'dotnet' | 'go')[];
  readonly dependencies?: readonly string[];
  readonly configFiles?: readonly string[];
  readonly configPatterns?: readonly RegExp[];
  readonly lockfiles?: readonly string[];
}

export interface DetectionContext {
  readonly files: readonly ScannedFile[];
  readonly warnings: TechnologyDetectionWarning[];
  readonly packageJsons: readonly ParsedPackageJson[];
  readonly otherManifests: readonly ParsedDependencyManifest[];
  readonly readEligibleFile: (file: ScannedFile) => Promise<string | null>;
}

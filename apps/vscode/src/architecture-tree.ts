import path from 'node:path';
import type {
  ProjectGraph,
  ScanResult,
  ScannedDirectory,
  ScannedFile,
  SourceAnalysisResult,
  SourceFileAnalysis,
  TechnologyDetectionResult,
} from '@aegus/contracts';
import { createGraphQuery, type ProjectGraphQuery } from '@aegus/project-graph';
import * as vscode from 'vscode';

export type ArchitectureNodeKind =
  | 'summary_root'
  | 'summary_item'
  | 'workspace_root'
  | 'directory'
  | 'file'
  | 'symbol'
  | 'message';

export interface ArchitectureNode {
  readonly id: string;
  readonly kind: ArchitectureNodeKind;
  readonly label: string;
  readonly description?: string;
  readonly tooltip?: string;
  readonly resourceUri?: vscode.Uri;
  readonly line?: number;
  readonly children: ArchitectureNode[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface MutableDirBucket {
  readonly name: string;
  readonly relativePath: string;
  readonly subdirs: Map<string, MutableDirBucket>;
  readonly files: ScannedFile[];
}

function countDirectAndNestedFiles(bucket: MutableDirBucket): number {
  let count = bucket.files.length;
  for (const sub of bucket.subdirs.values()) {
    count += countDirectAndNestedFiles(sub);
  }
  return count;
}

function buildDirectoryNodes(
  bucket: MutableDirBucket,
  rootUri: vscode.Uri,
  rootRelativePrefixToStrip: string,
  fileAnalysisByPath: ReadonlyMap<string, SourceFileAnalysis>
): ArchitectureNode[] {
  const dirNodes: ArchitectureNode[] = [...bucket.subdirs.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((sub) => {
      const children = buildDirectoryNodes(
        sub,
        rootUri,
        rootRelativePrefixToStrip,
        fileAnalysisByPath
      );
      const totalFiles = countDirectAndNestedFiles(sub);
      const dirUri = vscode.Uri.joinPath(
        rootUri,
        ...sub.relativePath.split('/').filter((s) => s !== '')
      );
      return {
        id: `dir:${rootUri.fsPath}:${sub.relativePath}`,
        kind: 'directory',
        label: sub.name,
        description: totalFiles === 0 ? 'empty' : `${String(totalFiles)} file${totalFiles === 1 ? '' : 's'}`,
        resourceUri: dirUri,
        children,
      };
    });

  const fileNodes: ArchitectureNode[] = [...bucket.files]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((file) => {
      const relWithinRoot =
        rootRelativePrefixToStrip !== '' &&
        file.relativePath.startsWith(`${rootRelativePrefixToStrip}/`)
          ? file.relativePath.slice(rootRelativePrefixToStrip.length + 1)
          : file.relativePath;

      const fileUri = vscode.Uri.joinPath(
        rootUri,
        ...relWithinRoot.split('/').filter((s) => s !== '')
      );
      const extLabel = file.extension || 'file';
      const statusSuffix = file.status !== 'analyzed' ? ` [${file.status}]` : '';
      const analysis = fileAnalysisByPath.get(file.relativePath);
      const symbolNodes: ArchitectureNode[] = analysis
        ? analysis.symbols.map((sym) => ({
            id: `sym:${sym.id}`,
            kind: 'symbol',
            label: `${sym.name} (${sym.kind})`,
            description: `L${String(sym.startLine)}${sym.exported ? ' • exported' : ''}`,
            tooltip: sym.signature ?? sym.id,
            resourceUri: fileUri,
            line: sym.startLine,
            children: [],
          }))
        : [];
      const symbolSuffix =
        analysis && analysis.symbols.length > 0
          ? ` • ${String(analysis.symbols.length)} symbol${analysis.symbols.length === 1 ? '' : 's'}`
          : '';

      return {
        id: `file:${rootUri.fsPath}:${file.relativePath}`,
        kind: 'file',
        label: file.name,
        description: `${extLabel} • ${formatBytes(file.sizeBytes)}${symbolSuffix}${statusSuffix}`,
        tooltip: `${file.relativePath} (${formatBytes(file.sizeBytes)})`,
        resourceUri: fileUri,
        children: symbolNodes,
      };
    });

  // Folders always sorted before files
  return [...dirNodes, ...fileNodes];
}

function computeRootLabels(roots: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return roots.map((root) => {
    const base = path.basename(path.resolve(root)) || 'root';
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    return count === 1 ? base : `${base}-${String(count)}`;
  });
}

function insertDirectoryPath(
  rootBucket: MutableDirBucket,
  dir: ScannedDirectory,
  prefixToStrip: string
): void {
  const rel =
    prefixToStrip !== '' && dir.relativePath.startsWith(`${prefixToStrip}/`)
      ? dir.relativePath.slice(prefixToStrip.length + 1)
      : dir.relativePath;

  if (rel === '' || rel === '.' || rel === prefixToStrip) {
    return;
  }

  const segments = rel.split('/').filter((s) => s !== '');
  let current = rootBucket;
  let acc = '';
  for (const seg of segments) {
    acc = acc === '' ? seg : `${acc}/${seg}`;
    let next = current.subdirs.get(seg);
    if (!next) {
      next = {
        name: seg,
        relativePath: acc,
        subdirs: new Map(),
        files: [],
      };
      current.subdirs.set(seg, next);
    }
    current = next;
  }
}

function insertFile(
  rootBucket: MutableDirBucket,
  file: ScannedFile,
  prefixToStrip: string
): void {
  const rel =
    prefixToStrip !== '' && file.relativePath.startsWith(`${prefixToStrip}/`)
      ? file.relativePath.slice(prefixToStrip.length + 1)
      : file.relativePath;

  const segments = rel.split('/').filter((s) => s !== '');
  if (segments.length <= 1) {
    rootBucket.files.push(file);
    return;
  }

  let current = rootBucket;
  let acc = '';
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i] ?? '';
    acc = acc === '' ? seg : `${acc}/${seg}`;
    let next = current.subdirs.get(seg);
    if (!next) {
      next = {
        name: seg,
        relativePath: acc,
        subdirs: new Map(),
        files: [],
      };
      current.subdirs.set(seg, next);
    }
    current = next;
  }
  current.files.push(file);
}

/**
 * Builds the architecture tree nodes from a {@link ScanResult} and optional {@link TechnologyDetectionResult}.
 */
export function buildArchitectureTree(params: {
  readonly workspaceFolders: readonly vscode.WorkspaceFolder[];
  readonly scanResult: ScanResult | undefined;
  readonly detectionResult?: TechnologyDetectionResult | undefined;
  readonly sourceAnalysisResult?: SourceAnalysisResult | undefined;
  readonly projectGraph?: ProjectGraph | undefined;
  readonly isStale?: boolean;
}): ArchitectureNode[] {
  const {
    workspaceFolders,
    scanResult,
    detectionResult,
    sourceAnalysisResult,
    projectGraph,
    isStale = false,
  } = params;

  if (workspaceFolders.length === 0) {
    return [
      {
        id: 'msg:no-workspace',
        kind: 'message',
        label: 'No workspace folder open',
        description: 'Open a project folder to inspect its architecture',
        children: [],
      },
    ];
  }

  if (!scanResult) {
    return [
      {
        id: 'msg:not-scanned',
        kind: 'message',
        label: 'Workspace not scanned yet',
        description: 'Run "Aegus: Show Architecture" or "Aegus: Refresh Architecture"',
        children: [],
      },
    ];
  }

  if (scanResult.status === 'failed') {
    const reason = scanResult.warnings[0]?.message ?? 'Scan failed';
    return [
      {
        id: 'msg:scan-failed',
        kind: 'message',
        label: 'Workspace scan failed',
        description: reason,
        children: [],
      },
    ];
  }

  const projectNames = workspaceFolders.map((f) => f.name).join(', ');
  const stats = scanResult.statistics;

  const languageText = detectionResult
    ? detectionResult.languages.length > 0
      ? detectionResult.languages
          .map((l) => `${l.displayName}${l.isPrimary ? ' (primary)' : ''}`)
          .join(', ')
      : 'None detected'
    : 'Not detected yet';

  const frameworkText = detectionResult
    ? detectionResult.frameworks.length > 0
      ? detectionResult.frameworks.map((f) => f.displayName).join(', ')
      : 'None detected'
    : 'Not detected yet';

  const configText = detectionResult
    ? detectionResult.configurations.length > 0
      ? detectionResult.configurations.map((c) => c.displayName).join(', ')
      : 'None detected'
    : 'Not detected yet';

  let unresolvedImportsCount = 0;
  if (sourceAnalysisResult) {
    for (const file of sourceAnalysisResult.analyzedFiles) {
      for (const imp of file.imports) {
        if (imp.resolutionStatus === 'unresolved_local') {
          unresolvedImportsCount += 1;
        }
      }
    }
  }

  const sourceIntelText = sourceAnalysisResult
    ? `${String(sourceAnalysisResult.statistics.filesAnalyzed)} AST analyzed, ${String(sourceAnalysisResult.statistics.totalSymbols)} symbols, ${String(unresolvedImportsCount)} unresolved local imports`
    : 'Not analyzed yet';

  const summaryNode: ArchitectureNode = {
    id: 'summary:root',
    kind: 'summary_root',
    label: 'Architecture Summary',
    description: isStale ? 'Stale — refresh recommended' : scanResult.status,
    children: [
      {
        id: 'summary:project',
        kind: 'summary_item',
        label: 'Project',
        description: projectNames,
        children: [],
      },
      {
        id: 'summary:directories',
        kind: 'summary_item',
        label: 'Directories',
        description: String(stats.directoriesDiscovered),
        children: [],
      },
      {
        id: 'summary:files',
        kind: 'summary_item',
        label: 'Files',
        description: `${String(stats.filesAnalyzed)} analyzed (${String(stats.filesDiscovered)} discovered, ${String(stats.filesExcluded)} excluded)`,
        children: [],
      },
      {
        id: 'summary:languages',
        kind: 'summary_item',
        label: 'Languages',
        description: languageText,
        children: [],
      },
      {
        id: 'summary:frameworks',
        kind: 'summary_item',
        label: 'Frameworks',
        description: frameworkText,
        children: [],
      },
      {
        id: 'summary:configurations',
        kind: 'summary_item',
        label: 'Configurations',
        description: configText,
        children: [],
      },
      {
        id: 'summary:source-intelligence',
        kind: 'summary_item',
        label: 'Source Intelligence',
        description: sourceIntelText,
        children: [],
      },
      {
        id: 'summary:entrypoints',
        kind: 'summary_item',
        label: 'Entry Points',
        description: 'Unverified (graph phase pending)',
        children: [],
      },
      {
        id: 'summary:scan-status',
        kind: 'summary_item',
        label: 'Scan Status',
        description: isStale
          ? `stale (last scan: ${scanResult.completedAt})`
          : `${scanResult.status} (${scanResult.completedAt})`,
        children: [],
      },
    ],
  };

  const fileAnalysisByPath = new Map<string, SourceFileAnalysis>();
  if (sourceAnalysisResult) {
    for (const fileAnalysis of sourceAnalysisResult.analyzedFiles) {
      fileAnalysisByPath.set(fileAnalysis.filePath, fileAnalysis);
    }
  }

  const isMultiRoot = scanResult.workspaceRoots.length > 1;
  const rootLabels = computeRootLabels(scanResult.workspaceRoots);

  const rootNodes: ArchitectureNode[] = scanResult.workspaceRoots.map((rootPath, index) => {
    const label = rootLabels[index] ?? path.basename(rootPath);
    const prefix = isMultiRoot ? label : '';
    const matchedFolder =
      workspaceFolders.find(
        (f) => path.resolve(f.uri.fsPath) === path.resolve(rootPath)
      ) ?? workspaceFolders[index];
    const rootUri = matchedFolder?.uri ?? vscode.Uri.file(rootPath);

    const bucket: MutableDirBucket = {
      name: label,
      relativePath: '.',
      subdirs: new Map(),
      files: [],
    };

    for (const dir of scanResult.directories) {
      if (!isMultiRoot || dir.relativePath === label || dir.relativePath.startsWith(`${label}/`)) {
        insertDirectoryPath(bucket, dir, prefix);
      }
    }

    for (const file of scanResult.files) {
      if (!isMultiRoot || file.relativePath.startsWith(`${label}/`)) {
        insertFile(bucket, file, prefix);
      }
    }

    const totalFiles = countDirectAndNestedFiles(bucket);
    const children = buildDirectoryNodes(bucket, rootUri, prefix, fileAnalysisByPath);

    return {
      id: `workspace:${rootPath}`,
      kind: 'workspace_root',
      label: matchedFolder?.name ?? label,
      description: `${String(totalFiles)} file${totalFiles === 1 ? '' : 's'}`,
      resourceUri: rootUri,
      children,
    };
  });

  const graphNodes: ArchitectureNode[] = [];
  if (projectGraph) {
    const query: ProjectGraphQuery = createGraphQuery(projectGraph);
    const cycles = query.findCycles();
    const connectivity = query.analyzeConnectivity();

    const cycleChildren: ArchitectureNode[] =
      cycles.length > 0
        ? cycles.map((cycle, idx) => ({
            id: `graph:cycle:${String(idx)}`,
            kind: 'summary_item',
            label: `Cycle ${String(idx + 1)} (${String(cycle.filePaths.length)} files)`,
            description: cycle.filePaths.join(' → '),
            children: [],
          }))
        : [
            {
              id: 'graph:cycles:none',
              kind: 'summary_item',
              label: 'None detected',
              children: [],
            },
          ];

    const connectedChildren: ArchitectureNode[] = connectivity.mostConnectedFiles
      .filter((f) => f.totalDegree > 0)
      .slice(0, 5)
      .map((f) => ({
        id: `graph:connected:${f.nodeId}`,
        kind: 'summary_item',
        label: f.relativePath ?? f.nodeId,
        description: `${String(f.totalDegree)} connection(s)`,
        children: [],
      }));

    graphNodes.push({
      id: 'graph:root',
      kind: 'summary_root',
      label: 'Dependency & Graph View',
      description: `${String(projectGraph.statistics.nodeCount)} nodes • ${String(projectGraph.statistics.edgeCount)} edges`,
      children: [
        {
          id: 'graph:cycles',
          kind: 'summary_item',
          label: 'Circular Dependencies',
          description: String(cycles.length),
          children: cycleChildren,
        },
        {
          id: 'graph:most-connected',
          kind: 'summary_item',
          label: 'Highly Connected Files',
          description: String(connectedChildren.length),
          children: connectedChildren,
        },
        {
          id: 'graph:isolated',
          kind: 'summary_item',
          label: 'Isolated Files',
          description: String(connectivity.isolatedFileIds.length),
          children: [],
        },
      ],
    });
  }

  return [summaryNode, ...graphNodes, ...rootNodes];
}

/**
 * VS Code TreeDataProvider displaying the active user project's scanned architecture.
 */
export class ArchitectureTreeDataProvider implements vscode.TreeDataProvider<ArchitectureNode> {
  private readonly onDidChangeTreeDataEmitter = new vscode.EventEmitter<
    ArchitectureNode | undefined
  >();
  public readonly onDidChangeTreeData = this.onDidChangeTreeDataEmitter.event;

  private rootNodes: ArchitectureNode[] = [];

  public constructor(initialFolders: readonly vscode.WorkspaceFolder[] = []) {
    this.rootNodes = buildArchitectureTree({
      workspaceFolders: initialFolders,
      scanResult: undefined,
    });
  }

  public update(params: {
    readonly workspaceFolders: readonly vscode.WorkspaceFolder[];
    readonly scanResult: ScanResult | undefined;
    readonly detectionResult?: TechnologyDetectionResult | undefined;
    readonly sourceAnalysisResult?: SourceAnalysisResult | undefined;
    readonly projectGraph?: ProjectGraph | undefined;
    readonly isStale?: boolean;
  }): void {
    this.rootNodes = buildArchitectureTree(params);
    this.onDidChangeTreeDataEmitter.fire(undefined);
  }

  public getRoots(): readonly ArchitectureNode[] {
    return this.rootNodes;
  }

  public getTreeItem(element: ArchitectureNode): vscode.TreeItem {
    const collapsible =
      element.children.length > 0
        ? element.kind === 'summary_root' || element.kind === 'workspace_root'
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None;

    const item = new vscode.TreeItem(element.label, collapsible);
    if (element.description !== undefined) {
      item.description = element.description;
    }
    if (element.tooltip !== undefined) {
      item.tooltip = element.tooltip;
    }
    if (element.resourceUri !== undefined) {
      item.resourceUri = element.resourceUri;
    }

    if (element.kind === 'directory' || element.kind === 'workspace_root') {
      item.iconPath = vscode.ThemeIcon.Folder;
    } else if (element.kind === 'file' && element.resourceUri) {
      item.iconPath = vscode.ThemeIcon.File;
      item.command = {
        command: 'vscode.open',
        title: 'Open File',
        arguments: [element.resourceUri],
      };
    } else if (element.kind === 'symbol' && element.resourceUri) {
      const lineIdx = Math.max(0, (element.line ?? 1) - 1);
      const pos = new vscode.Position(lineIdx, 0);
      item.command = {
        command: 'vscode.open',
        title: 'Open Symbol',
        arguments: [
          element.resourceUri,
          { selection: new vscode.Range(pos, pos) },
        ],
      };
    }

    return item;
  }

  public getChildren(element?: ArchitectureNode): ArchitectureNode[] {
    if (!element) {
      return this.rootNodes;
    }
    return element.children;
  }

  public dispose(): void {
    this.onDidChangeTreeDataEmitter.dispose();
  }
}

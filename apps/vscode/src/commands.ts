import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type {
  DetectionEvidence,
  ProjectGraph,
  ScanResult,
  SourceAnalysisResult,
  TechnologyDetectionResult,
} from '@aegus/contracts';
import type { AegusApplication } from '@aegus/core';
import type { SourceCodeAnalyzer, TechnologyDetector } from '@aegus/language-analyzers';
import { createGraphQuery, type ProjectGraphBuilder } from '@aegus/project-graph';
import type { ProjectScanner } from '@aegus/project-scanner';
import * as vscode from 'vscode';
import type { ArchitectureTreeDataProvider } from './architecture-tree.js';

function renderDashboardHtml(app: AegusApplication): string {
  const status = app.getStatus();
  const initializedAt = status.initializedAt ?? 'Not initialized';
  const errorMessage = status.error ? `${status.error.code}: ${status.error.message}` : 'None';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aegus Control Plane</title>
  <style>
    body {
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      padding: 24px;
      line-height: 1.5;
    }
    .card {
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      padding: 16px;
      margin-top: 16px;
    }
    code {
      font-family: var(--vscode-editor-font-family);
    }
  </style>
</head>
<body>
  <h1>Aegus Control Plane</h1>
  <p>Phase 1 Engineering Foundation is initialized and running locally.</p>
  <div class="card">
    <h2>Application Status</h2>
    <ul>
      <li><strong>Lifecycle State:</strong> <code>${status.state}</code></li>
      <li><strong>Initialized At:</strong> <code>${initializedAt}</code></li>
      <li><strong>Last Error:</strong> <code>${errorMessage}</code></li>
    </ul>
  </div>
  <div class="card">
    <h2>Implemented Foundation</h2>
    <ul>
      <li><code>@aegus/contracts</code> — Zod runtime schemas &amp; typed event contracts</li>
      <li><code>@aegus/core</code> — Application lifecycle &amp; typed event bus</li>
      <li><code>@aegus/telemetry</code> — Local structured logging with secret redaction</li>
    </ul>
  </div>
</body>
</html>`;
}

function areRootsMatching(
  folders: readonly vscode.WorkspaceFolder[],
  scanResult: ScanResult
): boolean {
  if (folders.length !== scanResult.workspaceRoots.length) {
    return false;
  }
  const current = folders.map((f) => path.resolve(f.uri.fsPath)).sort();
  const scanned = scanResult.workspaceRoots.map((r) => path.resolve(r)).sort();
  return current.every((val, idx) => val === scanned[idx]);
}

/**
 * Registers all VS Code commands and returns their disposables.
 */
export function registerCommands(
  app: AegusApplication,
  scanner: ProjectScanner,
  detector: TechnologyDetector,
  sourceAnalyzer: SourceCodeAnalyzer,
  graphBuilder: ProjectGraphBuilder,
  architectureTree: ArchitectureTreeDataProvider
): vscode.Disposable[] {
  let lastScanId: string | undefined;
  let lastScanResult: ScanResult | undefined;
  let lastDetectionResult: TechnologyDetectionResult | undefined;
  let lastSourceAnalysisResult: SourceAnalysisResult | undefined;
  let lastProjectGraph: ProjectGraph | undefined;

  const workspaceChangeSub = vscode.workspace.onDidChangeWorkspaceFolders(() => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const isStale = lastScanResult ? !areRootsMatching(folders, lastScanResult) : false;
    architectureTree.update({
      workspaceFolders: folders,
      scanResult: lastScanResult,
      detectionResult: lastDetectionResult,
      sourceAnalysisResult: lastSourceAnalysisResult,
      projectGraph: lastProjectGraph,
      isStale,
    });
  });
  const openDashboard = vscode.commands.registerCommand('aegus.openDashboard', () => {
    const panel = vscode.window.createWebviewPanel(
      'aegus.dashboard',
      'Aegus Dashboard',
      vscode.ViewColumn.One,
      { enableScripts: false }
    );
    panel.webview.html = renderDashboardHtml(app);
    app.logger.info('Opened Aegus dashboard panel');
  });

  const showStatus = vscode.commands.registerCommand('aegus.showStatus', async () => {
    const status = app.getStatus();
    const details = status.initializedAt
      ? `State: ${status.state} (initialized at ${status.initializedAt})`
      : `State: ${status.state}`;
    app.logger.info('Displayed Aegus status', { state: status.state });
    await vscode.window.showInformationMessage(`Aegus — ${details}`);
  });

  async function runArchitectureScan(forceRefresh: boolean): Promise<void> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      architectureTree.update({
        workspaceFolders: [],
        scanResult: undefined,
      });
      await vscode.window.showWarningMessage(
        'Aegus: Open at least one workspace folder to inspect its architecture.'
      );
      return;
    }

    const canReuse =
      !forceRefresh &&
      lastScanResult !== undefined &&
      (lastScanResult.status === 'completed' || lastScanResult.status === 'partial') &&
      areRootsMatching(folders, lastScanResult);

    if (canReuse && lastScanResult) {
      architectureTree.update({
        workspaceFolders: folders,
        scanResult: lastScanResult,
        detectionResult: lastDetectionResult,
        sourceAnalysisResult: lastSourceAnalysisResult,
        projectGraph: lastProjectGraph,
        isStale: false,
      });
      await vscode.commands.executeCommand('aegus.architectureView.focus');
      return;
    }

    const scanId = randomUUID();
    lastScanId = scanId;
    const workspaceRoots = folders.map((f) => f.uri.fsPath);

    try {
      const outcome = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Aegus: Building Project Architecture',
          cancellable: true,
        },
        async (progress, token) => {
          const cancelSub = token.onCancellationRequested(() => {
            void scanner.cancel(scanId);
          });

          try {
            progress.report({ message: 'Scanning workspace...' });
            const scanResult = await scanner.scan(
              { workspaceRoots },
              {
                scanId,
                onProgress: (info) => {
                  progress.report({
                    message: `${info.phase} (${String(info.filesAnalyzed)}/${String(info.filesDiscovered)} files)`,
                  });
                },
              }
            );

            let detectionResult: TechnologyDetectionResult | undefined;
            let sourceAnalysisResult: SourceAnalysisResult | undefined;
            let projectGraph: ProjectGraph | undefined;

            if (scanResult.status === 'completed' || scanResult.status === 'partial') {
              progress.report({ message: 'Detecting languages and frameworks...' });
              detectionResult = await detector.detect({ scanResult });

              progress.report({ message: 'Analyzing TypeScript/JavaScript ASTs...' });
              sourceAnalysisResult = await sourceAnalyzer.analyze({ scanResult });

              progress.report({ message: 'Building Project Graph...' });
              projectGraph = await graphBuilder.build({
                scanResult,
                technologyResult: detectionResult,
                sourceAnalysisResult,
              });
            }

            return { scanResult, detectionResult, sourceAnalysisResult, projectGraph };
          } finally {
            cancelSub.dispose();
          }
        }
      );

      lastScanResult = outcome.scanResult;
      lastDetectionResult = outcome.detectionResult;
      lastSourceAnalysisResult = outcome.sourceAnalysisResult;
      lastProjectGraph = outcome.projectGraph;

      architectureTree.update({
        workspaceFolders: folders,
        scanResult: outcome.scanResult,
        detectionResult: outcome.detectionResult,
        sourceAnalysisResult: outcome.sourceAnalysisResult,
        projectGraph: outcome.projectGraph,
        isStale: false,
      });

      await vscode.commands.executeCommand('aegus.architectureView.focus');

      if (outcome.scanResult.status === 'failed') {
        const reason = outcome.scanResult.warnings[0]?.message ?? 'Unknown scan error';
        await vscode.window.showErrorMessage(`Aegus: Architecture scan failed — ${reason}`);
      } else if (outcome.scanResult.status === 'cancelled') {
        await vscode.window.showInformationMessage('Aegus: Architecture scan cancelled.');
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      app.logger.error('Architecture visualization failed', { error: message });
      await vscode.window.showErrorMessage(`Aegus: Architecture visualization failed — ${message}`);
    }
  }

  const showArchitecture = vscode.commands.registerCommand('aegus.showArchitecture', async () => {
    await runArchitectureScan(false);
  });

  const refreshArchitecture = vscode.commands.registerCommand(
    'aegus.refreshArchitecture',
    async () => {
      await runArchitectureScan(true);
    }
  );

  const scanProject = vscode.commands.registerCommand('aegus.scanProject', async () => {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      await vscode.window.showWarningMessage(
        'Aegus: Open at least one workspace folder before scanning.'
      );
      return;
    }

    const scanId = randomUUID();
    lastScanId = scanId;
    const workspaceRoots = folders.map((folder) => folder.uri.fsPath);

    try {
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Aegus: Scanning Workspace',
          cancellable: true,
        },
        async (progress, token) => {
          const cancelSub = token.onCancellationRequested(() => {
            void scanner.cancel(scanId);
          });

          try {
            return await scanner.scan(
              { workspaceRoots },
              {
                scanId,
                onProgress: (info) => {
                  progress.report({
                    message: `${info.phase} (${String(info.filesAnalyzed)}/${String(info.filesDiscovered)} files)`,
                  });
                },
              }
            );
          } finally {
            cancelSub.dispose();
          }
        }
      );

      lastScanResult = result;
      const stats = result.statistics;

      if (result.status === 'cancelled') {
        await vscode.window.showInformationMessage('Aegus: Workspace scan cancelled.');
        return;
      }

      if (result.status === 'failed') {
        const reason = result.warnings[0]?.message ?? 'Unknown scan error';
        await vscode.window.showErrorMessage(`Aegus: Workspace scan failed — ${reason}`);
        return;
      }

      await vscode.window.showInformationMessage(
        `Aegus: Scan ${result.status} — ${String(stats.filesAnalyzed)} files analyzed, ${String(stats.filesExcluded)} excluded, ${String(stats.directoriesDiscovered)} directories (${String(stats.durationMs)} ms).`
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      app.logger.error('Workspace scan command failed', { error: message });
      await vscode.window.showErrorMessage(`Aegus: Scan error — ${message}`);
    }
  });

  const showScanStatus = vscode.commands.registerCommand('aegus.showScanStatus', async () => {
    if (!lastScanId) {
      await vscode.window.showInformationMessage('Aegus: No workspace scan has been run yet.');
      return;
    }

    const status = scanner.getStatus(lastScanId);
    if (!status) {
      await vscode.window.showInformationMessage('Aegus: No scan status available.');
      return;
    }

    const summary = lastScanResult
      ? `State: ${status.state} | Analyzed: ${String(lastScanResult.statistics.filesAnalyzed)} | Excluded: ${String(lastScanResult.statistics.filesExcluded)} | Duration: ${String(lastScanResult.statistics.durationMs)} ms`
      : `State: ${status.state} | Discovered: ${String(status.filesDiscovered)} | Analyzed: ${String(status.filesAnalyzed)}`;

    await vscode.window.showInformationMessage(`Aegus Scan (${status.scanId}): ${summary}`);
  });

  const detectTechnologies = vscode.commands.registerCommand(
    'aegus.detectTechnologies',
    async () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) {
        await vscode.window.showWarningMessage(
          'Aegus: Open at least one workspace folder before detecting technologies.'
        );
        return;
      }

      const workspaceRoots = folders.map((f) => f.uri.fsPath);
      const scanId = randomUUID();

      try {
        const detectionResult = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Aegus: Detecting Technologies',
            cancellable: true,
          },
          async (progress, token) => {
            const cancelSub = token.onCancellationRequested(() => {
              void scanner.cancel(scanId);
            });

            try {
              progress.report({ message: 'Scanning workspace files...' });
              const scanResult = await scanner.scan(
                { workspaceRoots },
                {
                  scanId,
                  onProgress: (info) => {
                    progress.report({
                      message: `Scanning (${String(info.filesAnalyzed)}/${String(info.filesDiscovered)} files)`,
                    });
                  },
                }
              );

              progress.report({ message: 'Analyzing manifests and extensions...' });
              return await detector.detect({ scanResult });
            } finally {
              cancelSub.dispose();
            }
          }
        );

        if (detectionResult.warnings.length > 0) {
          const warningSummary = detectionResult.warnings.map((w) => w.message).join('; ');
          await vscode.window.showWarningMessage(
            `Aegus: Detection completed with ${String(detectionResult.warnings.length)} warning(s): ${warningSummary}`
          );
        }

        const detections = [
          ...detectionResult.languages,
          ...detectionResult.frameworks,
          ...detectionResult.libraries,
          ...detectionResult.packageManagers,
          ...detectionResult.buildTools,
          ...detectionResult.configurations,
        ];

        if (detections.length === 0) {
          await vscode.window.showInformationMessage(
            'Aegus: No supported technologies detected in this workspace.'
          );
          return;
        }

        interface DetectionPickItem extends vscode.QuickPickItem {
          readonly evidenceList: readonly DetectionEvidence[];
        }

        const items: DetectionPickItem[] = detections.map((det) => ({
          label: `${det.displayName} (${det.category})`,
          description: `Confidence: ${String(Math.round(det.confidence * 100))}% • ${det.ecosystem}`,
          detail: `${String(det.evidence.length)} evidence item(s) • ${det.detectionMethod}`,
          evidenceList: det.evidence,
        }));

        const selected = await vscode.window.showQuickPick(items, {
          placeHolder: `Detected ${String(detectionResult.languages.length)} language(s) and ${String(detectionResult.frameworks.length)} framework(s). Select an item to inspect evidence.`,
        });

        if (!selected) {
          return;
        }

        interface EvidencePickItem extends vscode.QuickPickItem {
          readonly sourcePath: string;
        }

        const evidenceItems: EvidencePickItem[] = selected.evidenceList.map((ev) => ({
          label: ev.sourcePath,
          description: ev.evidenceType,
          detail: `${ev.description} (${ev.observedValue})`,
          sourcePath: ev.sourcePath,
        }));

        const selectedEvidence = await vscode.window.showQuickPick(evidenceItems, {
          placeHolder: `Evidence for ${selected.label}. Select a file to open it.`,
        });

        if (!selectedEvidence) {
          return;
        }

        for (const folder of folders) {
          const fileUri = vscode.Uri.joinPath(folder.uri, selectedEvidence.sourcePath);
          try {
            await vscode.workspace.fs.stat(fileUri);
            const doc = await vscode.workspace.openTextDocument(fileUri);
            await vscode.window.showTextDocument(doc);
            return;
          } catch {
            // Try next workspace folder
          }
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        app.logger.error('Technology detection command failed', { error: message });
        await vscode.window.showErrorMessage(`Aegus: Technology detection failed — ${message}`);
      }
    }
  );

  const analyzeSourceCode = vscode.commands.registerCommand(
    'aegus.analyzeSourceCode',
    async () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) {
        await vscode.window.showWarningMessage(
          'Aegus: Open at least one workspace folder before analyzing source code.'
        );
        return;
      }

      const workspaceRoots = folders.map((f) => f.uri.fsPath);
      const scanId = randomUUID();

      try {
        const analysis = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Aegus: Analyzing Source Code',
            cancellable: true,
          },
          async (progress, token) => {
            const controller = new AbortController();
            const cancelSub = token.onCancellationRequested(() => {
              controller.abort();
              void scanner.cancel(scanId);
            });

            try {
              progress.report({ message: 'Scanning workspace...' });
              const scanResult = await scanner.scan(
                { workspaceRoots },
                { scanId, signal: controller.signal }
              );
              lastScanId = scanResult.scanId;
              lastScanResult = scanResult;

              progress.report({ message: 'Detecting technologies...' });
              await detector.detect({ scanResult });

              progress.report({ message: 'Parsing TypeScript/JavaScript ASTs...' });
              const result = await sourceAnalyzer.analyze(
                { scanResult },
                {
                  signal: controller.signal,
                  onProgress: (done, total) => {
                    progress.report({
                      message: `Analyzing ASTs (${String(done)}/${String(total)} files)`,
                    });
                  },
                }
              );
              lastSourceAnalysisResult = result;
              architectureTree.update({
                workspaceFolders: folders,
                scanResult,
                detectionResult: lastDetectionResult,
                sourceAnalysisResult: result,
                isStale: false,
              });
              return result;
            } finally {
              cancelSub.dispose();
            }
          }
        );

        const stats = analysis.statistics;
        if (analysis.warnings.length > 0) {
          await vscode.window.showWarningMessage(
            `Aegus: Source analysis finished with ${String(analysis.warnings.length)} warning(s) and ${String(stats.filesUnsupported)} unsupported file(s).`
          );
        } else {
          await vscode.window.showInformationMessage(
            `Aegus: Analyzed ${String(stats.filesAnalyzed)} file(s) (${String(stats.totalSymbols)} symbols, ${String(stats.totalImports)} imports, ${String(stats.totalExports)} exports, ${String(stats.filesUnsupported)} unsupported).`
          );
        }

        interface SymbolOrImportPick extends vscode.QuickPickItem {
          readonly filePath: string;
          readonly line: number;
        }

        const items: SymbolOrImportPick[] = [];
        for (const file of analysis.analyzedFiles) {
          for (const sym of file.symbols) {
            items.push({
              label: `${sym.name} (${sym.kind})`,
              description: `${file.filePath}:${String(sym.startLine)}`,
              detail: sym.signature ?? (sym.exported ? 'exported' : 'local'),
              filePath: file.filePath,
              line: sym.startLine,
            });
          }
          for (const imp of file.imports) {
            items.push({
              label: `import "${imp.specifier}" (${imp.kind})`,
              description: `${file.filePath}:${String(imp.line)}`,
              detail: `${imp.resolutionStatus}${imp.resolvedPath ? ` → ${imp.resolvedPath}` : ''}`,
              filePath: file.filePath,
              line: imp.line,
            });
          }
        }

        if (items.length === 0) {
          return;
        }

        const picked = await vscode.window.showQuickPick(items, {
          placeHolder: `Inspect ${String(stats.totalSymbols)} symbol(s) and ${String(stats.totalImports)} import(s). Select to jump to source.`,
        });
        if (!picked) {
          return;
        }

        for (const folder of folders) {
          const fileUri = vscode.Uri.joinPath(folder.uri, picked.filePath);
          try {
            await vscode.workspace.fs.stat(fileUri);
            const doc = await vscode.workspace.openTextDocument(fileUri);
            const pos = new vscode.Position(Math.max(0, picked.line - 1), 0);
            await vscode.window.showTextDocument(doc, {
              selection: new vscode.Range(pos, pos),
            });
            return;
          } catch {
            // Try next folder
          }
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        app.logger.error('Source code analysis command failed', { error: message });
        await vscode.window.showErrorMessage(`Aegus: Source code analysis failed — ${message}`);
      }
    }
  );

  const analyzeFileImpact = vscode.commands.registerCommand(
    'aegus.analyzeFileImpact',
    async () => {
      if (!lastProjectGraph) {
        await runArchitectureScan(false);
      }

      if (!lastProjectGraph) {
        return;
      }

      const query = createGraphQuery(lastProjectGraph);
      const fileNodes = query.findNodesByType('FILE');
      if (fileNodes.length === 0) {
        await vscode.window.showInformationMessage('Aegus: No files available in the Project Graph.');
        return;
      }

      interface FilePickItem extends vscode.QuickPickItem {
        readonly nodeId: string;
      }

      const fileItems: FilePickItem[] = fileNodes.map((n) => ({
        label: n.relativePath ?? n.label,
        description: n.id,
        nodeId: n.id,
      }));

      const pickedFile = await vscode.window.showQuickPick(fileItems, {
        placeHolder: 'Select a file to inspect statically estimated change impact',
      });
      if (!pickedFile) {
        return;
      }

      const impact = query.analyzeImpact(pickedFile.nodeId);
      if (!impact) {
        return;
      }

      const allImpacted = [...impact.directDependents, ...impact.transitiveDependents];
      if (allImpacted.length === 0) {
        await vscode.window.showInformationMessage(
          `Aegus Impact (${pickedFile.label}): No statically estimated dependents found.`
        );
        return;
      }

      const folders = vscode.workspace.workspaceFolders ?? [];
      const impactItems = allImpacted.map((item) => ({
        label: `${item.node.relativePath ?? item.node.label} (depth ${String(item.depth)})`,
        description: item.node.type,
        detail: `Statically estimated • ${item.evidence[0]?.description ?? ''}`,
        relativePath: item.node.relativePath,
      }));

      const pickedImpact = await vscode.window.showQuickPick(impactItems, {
        placeHolder: `Statically estimated impact for ${pickedFile.label} (max depth ${String(impact.maxDepth)}, not runtime guaranteed)`,
      });

      if (!pickedImpact?.relativePath) {
        return;
      }

      for (const folder of folders) {
        const fileUri = vscode.Uri.joinPath(folder.uri, pickedImpact.relativePath);
        try {
          await vscode.workspace.fs.stat(fileUri);
          const doc = await vscode.workspace.openTextDocument(fileUri);
          await vscode.window.showTextDocument(doc);
          return;
        } catch {
          // Try next folder
        }
      }
    }
  );

  return [
    workspaceChangeSub,
    openDashboard,
    showStatus,
    showArchitecture,
    refreshArchitecture,
    scanProject,
    showScanStatus,
    detectTechnologies,
    analyzeSourceCode,
    analyzeFileImpact,
  ];
}

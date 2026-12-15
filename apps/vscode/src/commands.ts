import { randomUUID } from 'node:crypto';
import type { ScanResult } from '@aegus/contracts';
import type { AegusApplication } from '@aegus/core';
import type { ProjectScanner } from '@aegus/project-scanner';
import * as vscode from 'vscode';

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

/**
 * Registers all Phase 1 VS Code commands and returns their disposables.
 */
export function registerCommands(
  app: AegusApplication,
  scanner: ProjectScanner
): vscode.Disposable[] {
  let lastScanId: string | undefined;
  let lastScanResult: ScanResult | undefined;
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

  const showArchitecture = vscode.commands.registerCommand('aegus.showArchitecture', async () => {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      await vscode.window.showWarningMessage(
        'Aegus: Open the Aegus repository workspace to view architecture documentation.'
      );
      return;
    }

    for (const folder of folders) {
      const candidate = vscode.Uri.joinPath(
        folder.uri,
        'docs',
        'architecture',
        'system-overview.md'
      );
      try {
        await vscode.workspace.fs.stat(candidate);
        const doc = await vscode.workspace.openTextDocument(candidate);
        await vscode.window.showTextDocument(doc);
        app.logger.info('Opened architecture documentation', { path: candidate.fsPath });
        return;
      } catch {
        // Check next workspace folder if present
      }
    }

    await vscode.window.showWarningMessage(
      'Aegus: Could not find docs/architecture/system-overview.md in the current workspace.'
    );
  });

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

  return [openDashboard, showStatus, showArchitecture, scanProject, showScanStatus];
}

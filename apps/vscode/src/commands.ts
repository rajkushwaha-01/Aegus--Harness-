import type { AegusApplication } from '@aegus/core';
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
export function registerCommands(app: AegusApplication): vscode.Disposable[] {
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

  return [openDashboard, showStatus, showArchitecture];
}

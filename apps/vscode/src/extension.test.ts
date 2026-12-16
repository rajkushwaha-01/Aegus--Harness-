import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
  const appendLine = vi.fn();
  const showInformationMessage = vi.fn(() => Promise.resolve(undefined));
  const showWarningMessage = vi.fn(() => Promise.resolve(undefined));
  const showErrorMessage = vi.fn(() => Promise.resolve(undefined));
  const showQuickPick = vi.fn((items: unknown[]) => Promise.resolve(items[0]));
  const openTextDocument = vi.fn(() => Promise.resolve({ uri: 'doc' }));
  const showTextDocument = vi.fn(() => Promise.resolve(undefined));
  const executeCommand = vi.fn(() => Promise.resolve(undefined));
  const registerTreeDataProvider = vi.fn(() => ({ dispose: vi.fn() }));
  const stat = vi.fn(() => Promise.resolve({ type: 1 }));
  const createdPanels: Array<{ webview: { html: string } }> = [];
  let workspaceFolders: Array<{ name: string; uri: { fsPath: string } }> = [
    { name: 'react-vite', uri: { fsPath: `${process.cwd()}/fixtures/react-vite` } },
  ];

  return {
    registeredCommands,
    appendLine,
    showInformationMessage,
    showWarningMessage,
    showErrorMessage,
    showQuickPick,
    openTextDocument,
    showTextDocument,
    executeCommand,
    registerTreeDataProvider,
    stat,
    createdPanels,
    getWorkspaceFolders: () => workspaceFolders,
    setWorkspaceFolders: (folders: Array<{ name: string; uri: { fsPath: string } }>) => {
      workspaceFolders = folders;
    },
  };
});

vi.mock('vscode', () => ({
  ViewColumn: { One: 1 },
  ProgressLocation: { Notification: 15 },
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  ThemeIcon: {
    Folder: { id: 'folder' },
    File: { id: 'file' },
  },
  TreeItem: class {
    public description?: string;
    public tooltip?: string;
    public resourceUri?: unknown;
    public iconPath?: unknown;
    public command?: unknown;
    public constructor(
      public readonly label: string,
      public readonly collapsibleState: number
    ) {}
  },
  EventEmitter: class {
    public readonly event = vi.fn();
    public fire = vi.fn();
    public dispose = vi.fn();
  },
  Position: class {
    public constructor(
      public readonly line: number,
      public readonly character: number
    ) {}
  },
  Range: class {
    public constructor(
      public readonly start: unknown,
      public readonly end: unknown
    ) {}
  },
  Uri: {
    file: (fsPath: string) => ({ fsPath }),
    joinPath: (base: { fsPath: string }, ...segments: string[]) => ({
      fsPath: [base.fsPath, ...segments].join('/'),
    }),
  },
  window: {
    createOutputChannel: vi.fn(() => ({
      appendLine: mocks.appendLine,
      dispose: vi.fn(),
    })),
    createWebviewPanel: vi.fn(() => {
      const panel = { webview: { html: '' } };
      mocks.createdPanels.push(panel);
      return panel;
    }),
    registerTreeDataProvider: mocks.registerTreeDataProvider,
    withProgress: vi.fn(
      async (
        _options: unknown,
        task: (
          progress: { report: (v: unknown) => void },
          token: { onCancellationRequested: (cb: () => void) => { dispose: () => void } }
        ) => Promise<unknown>
      ) =>
        task(
          { report: vi.fn() },
          { onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })) }
        )
    ),
    showInformationMessage: mocks.showInformationMessage,
    showWarningMessage: mocks.showWarningMessage,
    showErrorMessage: mocks.showErrorMessage,
    showQuickPick: mocks.showQuickPick,
    showTextDocument: mocks.showTextDocument,
  },
  workspace: {
    get workspaceFolders() {
      return mocks.getWorkspaceFolders();
    },
    onDidChangeWorkspaceFolders: vi.fn(() => ({ dispose: vi.fn() })),
    fs: {
      stat: mocks.stat,
    },
    openTextDocument: mocks.openTextDocument,
  },
  commands: {
    executeCommand: mocks.executeCommand,
    registerCommand: vi.fn((name: string, handler: (...args: unknown[]) => unknown) => {
      mocks.registeredCommands.set(name, handler);
      return { dispose: vi.fn() };
    }),
  },
}));

import { activate, deactivate, getActiveApplication } from './extension.js';

describe('Aegus VS Code Extension', () => {
  afterEach(async () => {
    await deactivate();
    mocks.registeredCommands.clear();
    mocks.createdPanels.length = 0;
    mocks.setWorkspaceFolders([
      { name: 'react-vite', uri: { fsPath: `${process.cwd()}/fixtures/react-vite` } },
    ]);
    vi.clearAllMocks();
  });

  it('activates, initializes AegusApplication, registers tree view & commands, and deactivates cleanly', async () => {
    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = {
      subscriptions,
      extensionUri: { fsPath: '/extensions/aegus-extension' },
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);

    const app = getActiveApplication();
    expect(app).toBeDefined();
    expect(app?.getStatus().state).toBe('ready');
    expect(mocks.registerTreeDataProvider).toHaveBeenCalledWith(
      'aegus.architectureView',
      expect.anything()
    );

    // Execute aegus.openDashboard
    mocks.registeredCommands.get('aegus.openDashboard')?.();
    expect(mocks.createdPanels).toHaveLength(1);
    expect(mocks.createdPanels[0]?.webview.html).toContain('Aegus Control Plane');

    // Execute aegus.showStatus
    await mocks.registeredCommands.get('aegus.showStatus')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('State: ready')
    );

    // Execute aegus.showArchitecture (runs scan + focuses tree view)
    await mocks.registeredCommands.get('aegus.showArchitecture')?.();
    expect(mocks.executeCommand).toHaveBeenCalledWith('aegus.architectureView.focus');

    // Execute aegus.refreshArchitecture (forces new scan + focuses tree view)
    await mocks.registeredCommands.get('aegus.refreshArchitecture')?.();
    expect(mocks.executeCommand).toHaveBeenCalledWith('aegus.architectureView.focus');

    // Execute aegus.scanProject & aegus.showScanStatus
    await mocks.registeredCommands.get('aegus.scanProject')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Scan completed')
    );
    await mocks.registeredCommands.get('aegus.showScanStatus')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Aegus Scan')
    );

    // Execute aegus.detectTechnologies & aegus.analyzeSourceCode & aegus.analyzeFileImpact
    await mocks.registeredCommands.get('aegus.detectTechnologies')?.();
    expect(mocks.showQuickPick).toHaveBeenCalledTimes(2);
    await mocks.registeredCommands.get('aegus.analyzeSourceCode')?.();
    expect(mocks.showQuickPick).toHaveBeenCalledTimes(3);
    await mocks.registeredCommands.get('aegus.analyzeFileImpact')?.();
    expect(mocks.showQuickPick).toHaveBeenCalled();

    // Deactivate
    await deactivate();
    expect(getActiveApplication()).toBeUndefined();
    expect(app?.getStatus().state).toBe('disposed');
  });

  it('registers every command declared in apps/vscode/package.json and pushes disposables to context.subscriptions', async () => {
    const manifestPath = path.resolve(__dirname, '../package.json');
    const raw = await fs.readFile(manifestPath, 'utf8');
    const manifest = JSON.parse(raw) as {
      contributes?: { commands?: Array<{ command: string; title: string }> };
    };
    const declaredIds = (manifest.contributes?.commands ?? []).map((c) => c.command).sort();

    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = {
      subscriptions,
      extensionUri: { fsPath: '/extensions/aegus-extension' },
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);

    const registeredIds = [...mocks.registeredCommands.keys()].sort();
    expect(registeredIds).toEqual(declaredIds);
    expect(subscriptions.length).toBeGreaterThanOrEqual(declaredIds.length + 1);
  });

  it('warns cleanly when showArchitecture is run with no workspace open', async () => {
    mocks.setWorkspaceFolders([]);
    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = {
      subscriptions,
      extensionUri: { fsPath: '/extensions/aegus-extension' },
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);
    await mocks.registeredCommands.get('aegus.showArchitecture')?.();

    expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('Open at least one workspace folder')
    );
  });
});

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
  const stat = vi.fn(() => Promise.resolve({ type: 1 }));
  const createdPanels: Array<{ webview: { html: string } }> = [];

  return {
    registeredCommands,
    appendLine,
    showInformationMessage,
    showWarningMessage,
    showErrorMessage,
    showQuickPick,
    openTextDocument,
    showTextDocument,
    stat,
    createdPanels,
  };
});

vi.mock('vscode', () => ({
  ViewColumn: { One: 1 },
  ProgressLocation: { Notification: 15 },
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
    workspaceFolders: [{ uri: { fsPath: `${process.cwd()}/fixtures/react-vite` } }],
    fs: {
      stat: mocks.stat,
    },
    openTextDocument: mocks.openTextDocument,
  },
  commands: {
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
    vi.clearAllMocks();
  });

  it('activates, initializes AegusApplication, registers 3 commands, and deactivates cleanly', async () => {
    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = {
      subscriptions,
      extensionUri: { fsPath: '/extensions/aegus-extension' },
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);

    const app = getActiveApplication();
    expect(app).toBeDefined();
    expect(app?.getStatus().state).toBe('ready');
    expect(mocks.registeredCommands.has('aegus.openDashboard')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.showStatus')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.showArchitecture')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.scanProject')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.showScanStatus')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.detectTechnologies')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.analyzeSourceCode')).toBe(true);

    // Execute aegus.openDashboard
    mocks.registeredCommands.get('aegus.openDashboard')?.();
    expect(mocks.createdPanels).toHaveLength(1);
    expect(mocks.createdPanels[0]?.webview.html).toContain('Aegus Control Plane');
    expect(mocks.createdPanels[0]?.webview.html).toContain('ready');

    // Execute aegus.showStatus
    await mocks.registeredCommands.get('aegus.showStatus')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('State: ready')
    );

    // Execute aegus.showArchitecture
    await mocks.registeredCommands.get('aegus.showArchitecture')?.();
    expect(mocks.openTextDocument).toHaveBeenCalledTimes(1);
    expect(mocks.showTextDocument).toHaveBeenCalledTimes(1);

    // Execute aegus.scanProject & aegus.showScanStatus
    await mocks.registeredCommands.get('aegus.scanProject')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Scan completed')
    );
    await mocks.registeredCommands.get('aegus.showScanStatus')?.();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Aegus Scan')
    );

    // Execute aegus.detectTechnologies
    await mocks.registeredCommands.get('aegus.detectTechnologies')?.();
    expect(mocks.showQuickPick).toHaveBeenCalledTimes(2);

    // Execute aegus.analyzeSourceCode
    await mocks.registeredCommands.get('aegus.analyzeSourceCode')?.();
    expect(mocks.showQuickPick).toHaveBeenCalledTimes(3);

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
    // outputChannel + 7 command disposables
    expect(subscriptions.length).toBeGreaterThanOrEqual(declaredIds.length + 1);
  });

  it('resolves architecture documentation from extensionUri even when workspace root differs', async () => {
    const subscriptions: Array<{ dispose(): unknown }> = [];
    const extensionUri = { fsPath: '/installed/extensions/aegus-0.1.0' };
    const fakeContext = {
      subscriptions,
      extensionUri,
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);
    await mocks.registeredCommands.get('aegus.showArchitecture')?.();

    const expectedPath = '/installed/extensions/aegus-0.1.0/dist/docs/architecture/system-overview.md';
    expect(mocks.stat).toHaveBeenCalledWith({ fsPath: expectedPath });
    expect(mocks.openTextDocument).toHaveBeenCalledWith({ fsPath: expectedPath });
    expect(mocks.showTextDocument).toHaveBeenCalledTimes(1);
    expect(mocks.showErrorMessage).not.toHaveBeenCalled();
  });

  it('displays installation-level error when bundled architecture documentation is missing', async () => {
    mocks.stat.mockRejectedValueOnce(new Error('ENOENT'));

    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = {
      subscriptions,
      extensionUri: { fsPath: '/installed/extensions/aegus-0.1.0' },
    } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);
    await mocks.registeredCommands.get('aegus.showArchitecture')?.();

    expect(mocks.showErrorMessage).toHaveBeenCalledWith(
      'Aegus architecture documentation is unavailable in this installation.'
    );
    expect(mocks.openTextDocument).not.toHaveBeenCalled();
  });
});

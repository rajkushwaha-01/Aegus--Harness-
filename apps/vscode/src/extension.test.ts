import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
  const appendLine = vi.fn();
  const showInformationMessage = vi.fn(() => Promise.resolve(undefined));
  const showWarningMessage = vi.fn(() => Promise.resolve(undefined));
  const openTextDocument = vi.fn(() => Promise.resolve({ uri: 'doc' }));
  const showTextDocument = vi.fn(() => Promise.resolve(undefined));
  const stat = vi.fn(() => Promise.resolve({ type: 1 }));
  const createdPanels: Array<{ webview: { html: string } }> = [];

  return {
    registeredCommands,
    appendLine,
    showInformationMessage,
    showWarningMessage,
    openTextDocument,
    showTextDocument,
    stat,
    createdPanels,
  };
});

vi.mock('vscode', () => ({
  ViewColumn: { One: 1 },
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
    showInformationMessage: mocks.showInformationMessage,
    showWarningMessage: mocks.showWarningMessage,
    showTextDocument: mocks.showTextDocument,
  },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: '/workspace/aegus' } }],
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
    const fakeContext = { subscriptions } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);

    const app = getActiveApplication();
    expect(app).toBeDefined();
    expect(app?.getStatus().state).toBe('ready');
    expect(mocks.registeredCommands.has('aegus.openDashboard')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.showStatus')).toBe(true);
    expect(mocks.registeredCommands.has('aegus.showArchitecture')).toBe(true);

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

    // Deactivate
    await deactivate();
    expect(getActiveApplication()).toBeUndefined();
    expect(app?.getStatus().state).toBe('disposed');
  });
});

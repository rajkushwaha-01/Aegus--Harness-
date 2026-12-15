import { afterEach, describe, expect, it, vi } from 'vitest';

const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
const appendLineMock = vi.fn();
const showInformationMessageMock = vi.fn(async () => undefined);
const showWarningMessageMock = vi.fn(async () => undefined);
const openTextDocumentMock = vi.fn(async () => ({ uri: 'doc' }));
const showTextDocumentMock = vi.fn(async () => undefined);
const statMock = vi.fn(async () => ({ type: 1 }));
const createdPanels: Array<{ webview: { html: string } }> = [];

vi.mock('vscode', () => ({
  ViewColumn: { One: 1 },
  Uri: {
    joinPath: (base: { fsPath: string }, ...segments: string[]) => ({
      fsPath: [base.fsPath, ...segments].join('/'),
    }),
  },
  window: {
    createOutputChannel: vi.fn(() => ({
      appendLine: appendLineMock,
      dispose: vi.fn(),
    })),
    createWebviewPanel: vi.fn(() => {
      const panel = { webview: { html: '' } };
      createdPanels.push(panel);
      return panel;
    }),
    showInformationMessage: showInformationMessageMock,
    showWarningMessage: showWarningMessageMock,
    showTextDocument: showTextDocumentMock,
  },
  workspace: {
    workspaceFolders: [{ uri: { fsPath: '/workspace/aegus' } }],
    fs: {
      stat: statMock,
    },
    openTextDocument: openTextDocumentMock,
  },
  commands: {
    registerCommand: vi.fn((name: string, handler: (...args: unknown[]) => unknown) => {
      registeredCommands.set(name, handler);
      return { dispose: vi.fn() };
    }),
  },
}));

import { activate, deactivate, getActiveApplication } from './extension.js';

describe('Aegus VS Code Extension', () => {
  afterEach(async () => {
    await deactivate();
    registeredCommands.clear();
    createdPanels.length = 0;
    vi.clearAllMocks();
  });

  it('activates, initializes AegusApplication, registers 3 commands, and deactivates cleanly', async () => {
    const subscriptions: Array<{ dispose(): unknown }> = [];
    const fakeContext = { subscriptions } as unknown as Parameters<typeof activate>[0];

    await activate(fakeContext);

    const app = getActiveApplication();
    expect(app).toBeDefined();
    expect(app?.getStatus().state).toBe('ready');
    expect(registeredCommands.has('aegus.openDashboard')).toBe(true);
    expect(registeredCommands.has('aegus.showStatus')).toBe(true);
    expect(registeredCommands.has('aegus.showArchitecture')).toBe(true);

    // Execute aegus.openDashboard
    registeredCommands.get('aegus.openDashboard')?.();
    expect(createdPanels).toHaveLength(1);
    expect(createdPanels[0]?.webview.html).toContain('Aegus Control Plane');
    expect(createdPanels[0]?.webview.html).toContain('ready');

    // Execute aegus.showStatus
    await registeredCommands.get('aegus.showStatus')?.();
    expect(showInformationMessageMock).toHaveBeenCalledWith(
      expect.stringContaining('State: ready')
    );

    // Execute aegus.showArchitecture
    await registeredCommands.get('aegus.showArchitecture')?.();
    expect(openTextDocumentMock).toHaveBeenCalledTimes(1);
    expect(showTextDocumentMock).toHaveBeenCalledTimes(1);

    // Deactivate
    await deactivate();
    expect(getActiveApplication()).toBeUndefined();
    expect(app?.getStatus().state).toBe('disposed');
  });
});

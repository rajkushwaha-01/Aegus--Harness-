import { AegusApplication } from '@aegus/core';
import {
  DeterministicTechnologyDetector,
  TypeScriptSourceCodeAnalyzer,
} from '@aegus/language-analyzers';
import { DeterministicProjectGraphBuilder } from '@aegus/project-graph';
import { WorkspaceScanner } from '@aegus/project-scanner';
import { createLogger } from '@aegus/telemetry';
import * as vscode from 'vscode';
import { ArchitectureTreeDataProvider } from './architecture-tree.js';
import { registerCommands } from './commands.js';
import { createOutputChannelSink } from './output-sink.js';

let activeApplication: AegusApplication | undefined;

/**
 * Activates the Aegus VS Code extension, initializes core services, and registers commands.
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const outputChannel = vscode.window.createOutputChannel('Aegus');
  context.subscriptions.push(outputChannel);

  const logger = createLogger({
    component: 'aegus-vscode',
    level: 'info',
    sink: createOutputChannelSink(outputChannel),
  });

  const app = new AegusApplication({ logger });
  activeApplication = app;

  const scanner = new WorkspaceScanner(logger.child('project-scanner'));
  app.registerDisposable(scanner);

  const detector = new DeterministicTechnologyDetector({
    logger: logger.child('language-analyzers'),
  });

  const sourceAnalyzer = new TypeScriptSourceCodeAnalyzer({
    logger: logger.child('source-analyzer'),
  });

  const graphBuilder = new DeterministicProjectGraphBuilder({
    logger: logger.child('project-graph'),
  });

  const architectureTree = new ArchitectureTreeDataProvider(
    vscode.workspace.workspaceFolders ?? []
  );
  context.subscriptions.push(
    architectureTree,
    vscode.window.registerTreeDataProvider('aegus.architectureView', architectureTree)
  );

  const unsubscribeInit = app.events.subscribe('aegus.initialized', (payload) => {
    logger.info('Lifecycle event received: aegus.initialized', {
      timestamp: payload.timestamp,
    });
  });

  app.registerDisposable({
    dispose: () => {
      unsubscribeInit();
    },
  });

  const commandDisposables = registerCommands(
    app,
    scanner,
    detector,
    sourceAnalyzer,
    graphBuilder,
    architectureTree
  );
  context.subscriptions.push(...commandDisposables);

  await app.initialize();
}

/**
 * Deactivates the Aegus VS Code extension and disposes application services.
 */
export async function deactivate(): Promise<void> {
  if (activeApplication) {
    await activeApplication.dispose();
    activeApplication = undefined;
  }
}

/**
 * Exposes the active application instance for testing and diagnostics.
 */
export function getActiveApplication(): AegusApplication | undefined {
  return activeApplication;
}

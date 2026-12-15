import type { LogSink, StructuredLogEntry } from '@aegus/telemetry';
import type * as vscode from 'vscode';

/**
 * Local telemetry sink that writes structured log entries to a VS Code OutputChannel.
 */
export function createOutputChannelSink(channel: vscode.OutputChannel): LogSink {
  return {
    write(entry: StructuredLogEntry): void {
      const metadataText =
        entry.metadata !== undefined ? ` ${JSON.stringify(entry.metadata)}` : '';
      channel.appendLine(
        `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.component}] ${entry.message}${metadataText}`
      );
    },
  };
}

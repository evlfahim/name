import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('portpilot.hello', () => {
      vscode.window.showInformationMessage('PortPilot extension loaded');
    })
  );
}

export function deactivate(): void {}

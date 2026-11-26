import * as vscode from 'vscode';
import { discoverServers, checkPortConflict, findAvailablePort, LinkManager } from '@portpilot/core';
import { PortPilotTreeProvider } from './tree.js';
import { loadLinks, updateLink } from './store.js';

let treeProvider: PortPilotTreeProvider | undefined;
let statusBar: vscode.StatusBarItem | undefined;

export function activate(context: vscode.ExtensionContext): void {
  treeProvider = new PortPilotTreeProvider();
  const tree = vscode.window.createTreeView('portpilot.servers', { treeDataProvider: treeProvider });
  context.subscriptions.push(tree);

  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'portpilot.refresh';
  statusBar.show();
  context.subscriptions.push(statusBar);
  void refreshStatusBar();

  const refresh = vscode.commands.registerCommand('portpilot.refresh', async () => {
    await treeProvider?.refresh();
    await refreshStatusBar();
  });

  const expose = vscode.commands.registerCommand('portpilot.expose', async (port?: number) => {
    let targetPort = port;
    if (targetPort == null) {
      const servers = await discoverServers().catch(() => []);
      if (servers.length === 0) {
        vscode.window.showWarningMessage('No dev servers detected.');
        return;
      }
      const picked = await vscode.window.showQuickPick(
        servers.map(s => ({ label: `${s.host}:${s.port}`, description: s.processName, port: s.port })),
        { placeHolder: 'Select a dev server to expose' }
      );
      if (!picked) return;
      targetPort = picked.port;
    }
    await exposePort(targetPort);
  });

  const revoke = vscode.commands.registerCommand('portpilot.revoke', async (token?: string) => {
    const links = loadLinks().filter(l => l.revokedAt == null);
    if (links.length === 0) { vscode.window.showInformationMessage('No active links.'); return; }
    let target = token;
    if (!target) {
      const picked = await vscode.window.showQuickPick(
        links.map(l => ({ label: l.label ?? l.id, description: `:${l.targetPort}`, token: l.token })),
        { placeHolder: 'Select a link to revoke' }
      );
      if (!picked) return;
      target = picked.token;
    }
    const link = updateLink(target, { revokedAt: Date.now() });
    if (link) {
      vscode.window.showInformationMessage(`Link revoked: ${link.label ?? link.id}`);
      await treeProvider?.refresh();
      await refreshStatusBar();
    } else {
      vscode.window.showErrorMessage('Link not found.');
    }
  });

  const copyLink = vscode.commands.registerCommand('portpilot.copyLink', async (token?: string) => {
    const links = loadLinks();
    const link = token ? links.find(l => l.token === token || l.id === token) : undefined;
    if (!link) { vscode.window.showErrorMessage('Link not found.'); return; }
    const tunnelPort = vscode.workspace.getConfiguration('portpilot').get<number>('tunnelPort', 8787);
    const url = `http://127.0.0.1:${tunnelPort}/t/${link.token}/`;
    await vscode.env.clipboard.writeText(url);
    vscode.window.showInformationMessage(`Copied: ${url}`);
  });

  const conflicts = vscode.commands.registerCommand('portpilot.checkConflicts', async () => {
    const tunnelPort = vscode.workspace.getConfiguration('portpilot').get<number>('tunnelPort', 8787);
    const links = loadLinks();
    const registered = links.map(l => ({ id: l.id, port: l.targetPort, label: l.label }));
    const conflict = await checkPortConflict(tunnelPort, { links: registered });
    if (conflict) {
      const remap = await findAvailablePort(tunnelPort + 1, { links: registered }).catch(() => null);
      vscode.window.showWarningMessage(
        `Port ${tunnelPort} conflict: ${conflict.detail}`,
        ...(remap ? [`Use port ${remap.port}`] : [])
      );
    } else {
      vscode.window.showInformationMessage(`Port ${tunnelPort} is free.`);
    }
  });

  context.subscriptions.push(refresh, expose, revoke, copyLink, conflicts);
}

async function refreshStatusBar(): Promise<void> {
  if (!statusBar) return;
  const servers = await discoverServers().catch(() => []);
  const links = loadLinks().filter(l => l.revokedAt == null && (l.expiresAt == null || l.expiresAt > Date.now()));
  statusBar.text = `$(plug) PortPilot: ${servers.length} server${servers.length === 1 ? '' : 's'}, ${links.length} link${links.length === 1 ? '' : 's'}`;
  statusBar.tooltip = 'PortPilot — click to refresh';
}

async function exposePort(port: number): Promise<void> {
  const tunnelPort = vscode.workspace.getConfiguration('portpilot').get<number>('tunnelPort', 8787);
  const links = loadLinks();
  const registered = links.map(l => ({ id: l.id, port: l.targetPort, label: l.label }));
  const conflict = await checkPortConflict(tunnelPort, { links: registered });
  if (conflict) {
    const remap = await findAvailablePort(tunnelPort + 1, { links: registered }).catch(() => null);
    const choice = await vscode.window.showWarningMessage(
      `Tunnel port ${tunnelPort} conflict: ${conflict.detail}`,
      'Use suggested port', 'Continue anyway'
    );
    if (choice === 'Use suggested port' && remap) {
      vscode.window.showInformationMessage(`Suggested tunnel port: ${remap.port}. Update portpilot.tunnelPort in settings.`);
      return;
    }
    if (choice !== 'Continue anyway') return;
  }
  const label = await vscode.window.showInputBox({ prompt: 'Label for this link (optional)', placeHolder: 'my-app' });
  const mgr = new LinkManager();
  const link = mgr.create({ targetPort: port, label: label || undefined });
  const { addLink } = await import('./store.js');
  addLink(link);
  const url = `http://127.0.0.1:${tunnelPort}/t/${link.token}/`;
  await vscode.env.clipboard.writeText(url);
  vscode.window.showInformationMessage(`Link created and copied to clipboard: ${url}`);
  await treeProvider?.refresh();
  await refreshStatusBar();
}

export function deactivate(): void {}

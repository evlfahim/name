import * as vscode from 'vscode';
import { discoverServers, type DiscoveredServer, type Link } from '@portpilot/core';
import { loadLinks } from './store.js';

export type TreeItem =
  | { kind: 'server'; server: DiscoveredServer }
  | { kind: 'link'; link: Link };

export class PortPilotTreeProvider implements vscode.TreeDataProvider<TreeItem> {
  private _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  refresh(): void { this._onDidChange.fire(); }

  async getChildren(element?: TreeItem): Promise<TreeItem[]> {
    if (element) return [];
    const servers = await discoverServers().catch(() => [] as DiscoveredServer[]);
    const links = loadLinks().filter(l => l.revokedAt == null);
    const items: TreeItem[] = [];
    for (const s of servers) items.push({ kind: 'server', server: s });
    for (const l of links) items.push({ kind: 'link', link: l });
    return items;
  }

  getTreeItem(element: TreeItem): vscode.TreeItem {
    if (element.kind === 'server') {
      const s = element.server;
      const item = new vscode.TreeItem(`${s.host}:${s.port}`, vscode.TreeItemCollapsibleState.None);
      item.description = s.processName ? `${s.processName}${s.pid ? ` (pid ${s.pid})` : ''}` : 'dev server';
      item.tooltip = `Dev server on port ${s.port}`;
      item.contextValue = 'server';
      item.iconPath = new vscode.ThemeIcon('server-process');
      item.command = { command: 'portpilot.expose', title: 'Expose', arguments: [s.port] };
      return item;
    }
    const l = element.link;
    const item = new vscode.TreeItem(`${l.label ?? `link ${l.id.slice(0, 6)}`} → :${l.targetPort}`, vscode.TreeItemCollapsibleState.None);
    const expired = l.expiresAt != null && l.expiresAt <= Date.now();
    item.description = expired ? 'expired' : 'active';
    item.tooltip = `Token: ${l.token}\nTarget: ${l.targetHost}:${l.targetPort}`;
    item.contextValue = 'link';
    item.iconPath = new vscode.ThemeIcon(expired ? 'clock' : 'link-external');
    item.command = { command: 'portpilot.copyLink', title: 'Copy link', arguments: [l.token] };
    return item;
  }
}

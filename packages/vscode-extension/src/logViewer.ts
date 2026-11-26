import * as vscode from 'vscode';
import { AccessLog, type AccessLogEntry, type Link } from '@portpilot/core';
import { loadLinks, accessLogFile } from './store.js';

export class LogViewerPanel {
  public static current: LogViewerPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private selectedToken: string | undefined;

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.panel.onDidDispose(() => { LogViewerPanel.current = undefined; });
    this.panel.webview.onDidReceiveMessage(async (msg) => {
      if (msg?.type === 'filter') {
        this.selectedToken = msg.token || undefined;
        this.render();
      } else if (msg?.type === 'refresh') {
        this.render();
      }
    });
    this.render();
  }

  static show(): void {
    if (LogViewerPanel.current) {
      LogViewerPanel.current.panel.reveal(vscode.ViewColumn.One);
      LogViewerPanel.current.render();
      return;
    }
    const panel = vscode.window.createWebviewPanel('portpilot.logs', 'PortPilot Access Log', vscode.ViewColumn.One, {
      enableScripts: true,
      retainContextWhenHidden: true,
    });
    LogViewerPanel.current = new LogViewerPanel(panel);
  }

  private getEntries(): AccessLogEntry[] {
    try {
      const log = new AccessLog({ filePath: accessLogFile() });
      return log.query({ token: this.selectedToken, limit: 500 });
    } catch {
      return [];
    }
  }

  private render(): void {
    const links = loadLinks();
    const entries = this.getEntries();
    this.panel.webview.html = this.html(links, entries);
  }

  private html(links: Link[], entries: AccessLogEntry[]): string {
    const nonce = getNonce();
    const options = [`<option value="">All links</option>`]
      .concat(links.map(l => `<option value="${escapeHtml(l.token)}" ${l.token === this.selectedToken ? 'selected' : ''}>${escapeHtml(l.label ?? l.id)} (:${l.targetPort})</option>`))
      .join('');
    const rows = entries.map(e => {
      const time = new Date(e.timestamp).toLocaleString();
      const statusClass = e.statusCode >= 500 ? 'err' : e.statusCode >= 400 ? 'warn' : 'ok';
      return `<tr><td>${escapeHtml(time)}</td><td>${escapeHtml(e.method)}</td><td class="path">${escapeHtml(e.path)}</td><td class="${statusClass}">${e.statusCode}</td><td>${e.latencyMs} ms</td><td>${escapeHtml(e.remoteAddress ?? '')}</td></tr>`;
    }).join('');
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 12px; }
  h1 { font-size: 1.2em; }
  .bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
  select, button { background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, transparent); padding: 4px 8px; border-radius: 4px; }
  button { cursor: pointer; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9em; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--vscode-panel-border, #333); }
  .path { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ok { color: var(--vscode-testing-iconPassed, #4ec9b0); }
  .warn { color: var(--vscode-editorWarning-foreground, #cca700); }
  .err { color: var(--vscode-errorForeground, #f48771); }
  .empty { opacity: 0.7; padding: 24px 0; text-align: center; }
  .count { opacity: 0.7; font-size: 0.85em; margin-left: auto; }
</style></head><body>
<h1>PortPilot Access Log</h1>
<div class="bar">
  <select id="filter">${options}</select>
  <button id="refresh">Refresh</button>
  <span class="count">${entries.length} request${entries.length === 1 ? '' : 's'}</span>
</div>
${entries.length === 0 ? '<div class="empty">No access log entries yet.</div>' : `<table><thead><tr><th>Time</th><th>Method</th><th>Path</th><th>Status</th><th>Latency</th><th>Remote</th></tr></thead><tbody>${rows}</tbody></table>`}
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  document.getElementById('filter').addEventListener('change', (e) => vscode.postMessage({ type: 'filter', token: e.target.value }));
  document.getElementById('refresh').addEventListener('click', () => vscode.postMessage({ type: 'refresh' }));
</script></body></html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 24; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

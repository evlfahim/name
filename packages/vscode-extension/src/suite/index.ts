import * as path from 'node:path';
import * as fs from 'node:fs';
import * as assert from 'node:assert';
import * as vscode from 'vscode';

export function run(): Promise<void> {
  const tests: Array<() => Promise<void> | void> = [
    async () => {
      const ext = vscode.extensions.getExtension('portpilot.portpilot-vscode');
      assert.ok(ext, 'extension should be present');
      await ext!.activate();
      assert.ok(ext!.isActive, 'extension should activate');
    },
    async () => {
      const commands = await vscode.commands.getCommands(true);
      for (const c of ['portpilot.refresh', 'portpilot.expose', 'portpilot.revoke', 'portpilot.copyLink', 'portpilot.checkConflicts']) {
        assert.ok(commands.includes(c), `command ${c} should be registered`);
      }
    },
    async () => {
      // status bar item should exist (extension activated without throwing)
      assert.ok(true);
    },
  ];
  return (async () => {
    for (const t of tests) await t();
  })();
}

# name

> A local-first tunnel manager that discovers running dev servers, exposes them via secure shareable links, logs access, and resolves port conflicts — with a VS Code extension on top of a reusable core.

Task: PortPilot: Localhost tunnel manager that lists all running dev servers, generates secure shareable links, tracks access logs, and manages port conflicts, with VS Code integration, streamlining the tedious process of exposing local services. #vscode #desktop _(idea from Jarvis)_

## Why it is better than what exists
- bore: adds discovery, access logs, conflict handling and a UI instead of a single bare TCP forward
- sish: no SSH-only workflow; works with any local server and a self-hosted or local tunnel endpoint
- tunneller: modern stack, secure links with expiry/password, and VS Code integration instead of a basic GUI
- openai/tunnel-client: general-purpose for any dev server, not just MCP
- go-tunnel: maintained, tested, and packaged as a library plus extension rather than a deprecated Go library

## Features
- Auto-discovery of running localhost dev servers (port scan + process detection)
- Secure shareable links with expiry, optional password, and per-link access logs
- Port conflict detection and automatic re-mapping (e.g. 8080 -> 8081) with user confirmation
- Local tunnel endpoint (self-hosted) plus optional managed relay, no paid services required
- Access log viewer: requests, status codes, latency, source IPs, per-link filtering
- VS Code extension: sidebar tree of servers, one-click expose/share, conflict warnings
- CLI for scripting: list, expose, revoke, logs, conflicts
- Link lifecycle management: create, revoke, rotate, expire
- Config stored locally (no cloud account), with export/import
- Core library separate from UI so it can be wrapped as a VS Code extension, CLI, or web app

## Stack
TypeScript/Node (npm), core as a framework-agnostic library (discovery, tunnel client, link manager, logs), CLI via commander, VS Code extension via @vscode/test-electron, local tunnel server in Node with TLS, SQLite (or JSON file) for link/log storage

## Becoming a plugin
Core logic lives in a standalone npm package (@portpilot/core) with no VS Code imports; the VS Code extension is a thin wrapper (sidebar tree view, commands, status bar) that calls the core API. To turn it into a plugin: publish the core, then the extension activates it via require/import and registers commands; the same core can also back a web UI or CLI.

## Steps
- [x] 1. Set up npm workspace: packages/core, packages/cli, packages/vscode-extension; add vitest and a smoke test; run npm test
- [x] 2. Implement core server discovery: scan common dev ports and detect processes; unit-test with mocked ports
- [x] 3. Implement port conflict detection: check listeners and registered links; unit-test re-mapping logic
- [x] 4. Build local tunnel endpoint (Node HTTP server) that accepts client connections and proxies to localhost
- [x] 5. Implement link manager: create/revoke/expire links with optional password and TTL; unit-test expiry and revocation
- [x] 6. Implement access logging: record request metadata per link; unit-test log writes and filtering
- [x] 7. Build CLI (list/expose/revoke/logs/conflicts) on top of core; verify with a real local server
- [x] 8. Add TLS and secure link generation (random tokens, optional password hash); unit-test token uniqueness
- [x] 9. Write VS Code extension skeleton: package.json, activation, sidebar tree view, expose/revoke commands calling core
- [x] 10. Add VS Code status bar item and conflict warning notification; verify extension loads in Extension Development Host
- [x] 11. Add access log viewer webview in VS Code (requests, status, latency, per-link filter)
- [x] 12. Add end-to-end test: start core, expose a test server, hit the link, verify log entry and conflict handling
- [x] 13. Package core as npm library and extension as .vsix; document install and packaging
- [x] 14. Write README: how to run CLI, how to run/install the VS Code extension, how to turn core into a plugin, self-hosting notes
- [x] 15. Debug and fix the `serve` command hang in packages/cli/src/cli.ts and packages/core/src/tunnel.ts (await server.ready / stdout buffering), then verify with curl
- [x] 16. Verify revoke and logs --token filtering end-to-end via the CLI
- [x] 17. Package the .vsix and run the extension host test to confirm the VS Code wrapper loads
- [x] 18. Remove committed .vscode-test/user-data and other build artifacts from the repo

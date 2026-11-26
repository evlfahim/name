# PortPilot

Local-first tunnel manager: discovers running dev servers, exposes them via secure shareable links, logs access, and resolves port conflicts — with a VS Code extension on top of a reusable core.

## Screenshots

_Screenshots coming soon — see `docs/screenshots/`._

## Why PortPilot

| Tool | What it does | Where PortPilot wins |
| --- | --- | --- |
| bore | Single bare TCP forward | Adds discovery, access logs, conflict handling and a UI |
| sish | SSH-only workflow | Works with any local server and a self-hosted/local tunnel endpoint |
| tunneller | Basic GUI | Modern stack, secure links with expiry/password, VS Code integration |
| openai/tunnel-client | General-purpose (MCP-focused) | General-purpose for any dev server, not just MCP |
| go-tunnel | Deprecated Go library | Maintained, tested, packaged as a library + extension |

## Features

- Auto-discovery of running localhost dev servers (port scan + process detection)
- Secure shareable links with expiry, optional password, and per-link access logs
- Port conflict detection and automatic re-mapping (e.g. 8080 → 8081) with user confirmation
- Local tunnel endpoint (self-hosted) plus optional managed relay — no paid services required
- Access log viewer: requests, status codes, latency, source IPs, per-link filtering
- VS Code extension: sidebar tree of servers, one-click expose/share, conflict warnings
- CLI for scripting: list, expose, revoke, logs, conflicts
- Link lifecycle management: create, revoke, rotate, expire
- Config stored locally (no cloud account), with export/import
- Core library separate from UI so it can be wrapped as a VS Code extension, CLI, or web app

## Install

```sh
npm install
npm run build
```

## Run

### CLI

```sh
node packages/cli/dist/cli.js list                       # discover running dev servers
node packages/cli/dist/cli.js list --ports 3000,5173,8080
node packages/cli/dist/cli.js expose --port 3000 --ttl 2h --label "my app"
node packages/cli/dist/cli.js expose --port 3000 --password secret --ttl 30m
node packages/cli/dist/cli.js serve --port 8787          # run the local tunnel endpoint
node packages/cli/dist/cli.js logs --token <token> --limit 50
node packages/cli/dist/cli.js conflicts --port 8787
node packages/cli/dist/cli.js revoke --id <link-id-or-token>
```

Install globally from the packed tarball:

```sh
cd packages/cli && npm pack
npm install -g portpilot-cli-0.1.0.tgz
portpilot list
```

State lives in `~/.portpilot` (override with `PORT_PILOT_HOME`): links and the access log (`access-log.jsonl`).

### VS Code extension

```sh
cd packages/vscode-extension
npm run build          # tsc + esbuild bundle -> dist/extension.cjs
npx vsce package --no-dependencies
code --install-extension portpilot-vscode-0.1.0.vsix
```

The extension activates on startup and provides:

- Sidebar tree of discovered servers and links
- Status bar item with live server/link counts (warning state on tunnel-port conflict)
- Commands: Refresh, Expose Server, Revoke Link, Copy Link, Check Port Conflicts, Show Access Log (webview with per-link filter)
- Conflict notification with a suggested-port action

## Tests

```sh
npm test          # vitest suite (core unit + e2e)
npm run typecheck
```

## Turning core into a plugin

`@portpilot/core` has no VS Code imports. Any host (extension, CLI, web app) can:

```ts
import {
  discoverServers, checkPortConflict, findAvailablePort,
  LinkManager, AccessLog, createTunnelServer, generateSelfSignedCert,
} from '@portpilot/core';
```

To turn core into a plugin: publish `@portpilot/core`, then in your host `import` it, register your commands/views, and persist links/logs through the core classes (`LinkManager`, `AccessLog`). The VS Code extension is the reference wrapper; `packages/cli` shows the CLI pattern.

## Self-hosting

The tunnel endpoint is a local Node HTTP server (`createTunnelServer`). It proxies `/t/<token>/...` requests to the target localhost port and reports each request via `onRequest`. Run it alongside the CLI/extension (`portpilot serve --port 8787`) or embed it in your own host. TLS is optional via `generateSelfSignedCert`. No cloud account required; all state lives in `~/.portpilot` (override with `PORT_PILOT_HOME`).

## Security notes

- Links use random tokens; optional passwords are hashed (never stored in plaintext).
- Links expire after a TTL; revocation removes the route immediately.
- Access logs record method, path, status, latency and remote address per link.
- The tunnel endpoint binds to localhost by default; only expose it on a trusted network or behind TLS.

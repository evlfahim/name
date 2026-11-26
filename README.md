# PortPilot

Local-first tunnel manager: discovers running dev servers, exposes them via secure shareable links, logs access, and resolves port conflicts — with a VS Code extension on top of a reusable core.

## Layout
- `packages/core` — framework-agnostic library (`@portpilot/core`): discovery, tunnel endpoint, link manager, access log, TLS, port conflicts
- `packages/cli` — CLI (`@portpilot/cli`, `portpilot` binary)
- `packages/vscode-extension` — VS Code extension (thin wrapper over core)

## Develop
```sh
npm install
npm test          # vitest suite (core unit + e2e)
npm run build     # build all packages
npm run typecheck
```

## CLI
Build once, then run from the workspace:
```sh
npm run build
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

## VS Code extension
```sh
cd packages/vscode-extension
npm run build          # tsc + esbuild bundle -> dist/extension.cjs
npm run test:headless  # Extension Development Host under xvfb (optional)
npx vsce package --no-dependencies
code --install-extension portpilot-vscode-0.1.0.vsix
```
Or install from the `.vsix` via Extensions: Install from VSIX. The extension activates on startup and provides:
- Sidebar tree of discovered servers and links
- Status bar item with live server/link counts (warning state on tunnel-port conflict)
- Commands: Refresh, Expose Server, Revoke Link, Copy Link, Check Port Conflicts, Show Access Log (webview with per-link filter)
- Conflict notification with a suggested-port action

## Packaging
- Core library: `cd packages/core && npm pack` → `portpilot-core-<version>.tgz` (files: `dist/`, `LICENSE`, `README`). Publish with `npm publish --access public` (requires npm credentials; not done automatically).
- Extension: `cd packages/vscode-extension && npx vsce package --no-dependencies` → `portpilot-vscode-<version>.vsix`.
- Both artifacts are gitignored (`*.tgz`, `*.vsix`); build them locally and attach to releases.

## Turning core into a plugin
`@portpilot/core` has no VS Code imports. Any host (extension, CLI, web app) can:
```ts
import {
  discoverServers, checkPortConflict, findAvailablePort,
  LinkManager, AccessLog, createTunnelServer, generateSelfSignedCert,
} from '@portpilot/core';
```
The VS Code extension is the reference wrapper: it registers commands and a tree view that call the core API and persist links via a local store (`~/.portpilot` or `PORT_PILOT_HOME`). To turn core into a plugin: publish `@portpilot/core`, then in your host `import` it, register your commands/views, and persist links/logs through the core classes (`LinkManager`, `AccessLog`). The same core can back a web UI or CLI — see `packages/cli` for the CLI pattern.

## Self-hosting
The tunnel endpoint is a local Node HTTP server (`createTunnelServer`). It proxies `/t/<token>/...` requests to the target localhost port and reports each request via `onRequest` (the CLI/extension enforce link expiry/password and write access-log entries). Run it alongside the CLI/extension (`portpilot serve --port 8787`) or embed it in your own host:
```ts
import { createTunnelServer } from '@portpilot/core';
const server = createTunnelServer({
  port: 8787,
  routes: [{ token: '<token>', targetHost: '127.0.0.1', targetPort: 3000 }],
  onRequest: (info) => console.log(info.method, info.path, info.statusCode, info.latencyMs + 'ms'),
});
await server.ready;
```
TLS is optional via `generateSelfSignedCert`. No cloud account required; all state lives in `~/.portpilot` (override with `PORT_PILOT_HOME`).

## Security notes
- Links use random tokens; optional passwords are hashed (never stored in plaintext).
- Links expire after a TTL; revocation removes the route immediately.
- Access logs record method, path, status, latency and remote address per link.
- The tunnel endpoint binds to localhost by default; only expose it on a trusted network or behind TLS.

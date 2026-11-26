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
```sh
npm run build
node packages/cli/dist/cli.js list
node packages/cli/dist/cli.js expose --port 3000 --ttl 3600
node packages/cli/dist/cli.js logs --link <id>
node packages/cli/dist/cli.js conflicts
node packages/cli/dist/cli.js revoke --id <link-id>
```
Install globally from the packed tarball: `npm install -g packages/cli/portpilot-cli-0.1.0.tgz` (or `npm link` in the workspace).

## VS Code extension
```sh
cd packages/vscode-extension
npm run build
npm run test:headless   # Extension Development Host under xvfb
npx vsce package --no-dependencies
code --install-extension portpilot-vscode-0.1.0.vsix
```
The extension activates on startup, shows a sidebar tree of discovered servers and links, a status bar item with live counts, and commands: Refresh, Expose Server, Revoke Link, Copy Link, Check Port Conflicts, Show Access Log.

## Packaging
- Core library: `cd packages/core && npm pack` → `portpilot-core-<version>.tgz` (files: `dist/`, `LICENSE`, `README`). Publish with `npm publish --access public` (requires npm credentials; not done automatically).
- Extension: `cd packages/vscode-extension && npx vsce package --no-dependencies` → `portpilot-vscode-<version>.vsix`. Install with `code --install-extension <file>.vsix` or via Extensions: Install from VSIX.
- Both artifacts are gitignored (`*.tgz`, `*.vsix`); build them locally and attach to releases.

## Turning core into a plugin
`@portpilot/core` has no VS Code imports. Any host (extension, CLI, web app) can `import { discoverServers, checkPortConflict, findAvailablePort, LinkManager, AccessLog, createTunnelServer, generateSelfSignedCert } from '@portpilot/core'`. The VS Code extension is the reference wrapper: it registers commands and a tree view that call the core API and persist links via a local store (`~/.portpilot` or `PORT_PILOT_HOME`).

## Self-hosting
The tunnel endpoint is a local Node HTTP server (`createTunnelServer`). It proxies `/t/<token>/...` requests to the target localhost port, enforces link expiry/password, and writes access-log entries. Run it alongside the CLI/extension or embed it in your own host. TLS is optional via `generateSelfSignedCert`. No cloud account required; all state lives in `~/.portpilot` (override with `PORT_PILOT_HOME`).

## Security notes
- Links use random tokens; optional passwords are hashed (never stored in plaintext).
- Links expire after a TTL; revocation removes the route immediately.
- Access logs record method, path, status, latency and remote address per link.

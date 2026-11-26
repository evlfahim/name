# PortPilot

Local-first tunnel manager: discovers running dev servers, exposes them via secure shareable links, logs access, and resolves port conflicts — with a VS Code extension on top of a reusable core.

## Layout
- `packages/core` — framework-agnostic library (`@portpilot/core`)
- `packages/cli` — CLI (`@portpilot/cli`, `portpilot` binary)
- `packages/vscode-extension` — VS Code extension (thin wrapper over core)

## Develop
```sh
npm install
npm test        # vitest smoke tests
npm run build   # build all packages
npm run typecheck
```

## Status
Step 1 (workspace + smoke test) done. See SENTRY-PLAN.md for the full roadmap.

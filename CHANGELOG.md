# Changelog

## 0.1.0

Initial release.

- Core library (`@portpilot/core`): dev-server discovery (port scan + process detection), port conflict detection with automatic re-mapping, link manager (create/revoke/expire with optional password and TTL), access logging with per-link filtering, local tunnel endpoint with optional TLS, secure link generation (random tokens, hashed passwords).
- CLI (`@portpilot/cli`): `list`, `expose`, `revoke`, `logs`, `conflicts`, `serve`.
- VS Code extension: sidebar tree of servers/links, status bar counts, expose/revoke/copy commands, conflict warnings, access-log webview with per-link filter.
- Tests: vitest unit + e2e suite; headless extension host test.

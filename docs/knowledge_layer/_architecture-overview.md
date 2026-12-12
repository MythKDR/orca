# Orca architecture overview

This is the map for an agent that needs the shape of the system before reading a
domain doc. It stays at the level of boundaries and flows; details live in
`domains/`.

## Runtime shape

```
Electron main (src/main)
├── desktop core: Store + runtime service + RPC dispatcher (core-desktop)
├── backend utility process (optional owner of the core)
├── window / menu / tray / dialogs (window, menu, tray)
├── terminal daemon (daemon, daemon-entry) ── owns PTYs, outlives the app
├── host server "orcad" (orcad/main) ── serves SSH/WSL/paired hosts
├── plugins host, foreign SQLite readers, workers (separate entries)
└── preload bridge (src/preload) ── window.api

Renderer (src/renderer)          Web client (vite.web.config.ts)
└── React UI + stores            └── same UI with web-preload-api.ts
    │
    └── host RPC over runtime:call ──► dispatcher ──► methods (host or remote)
                                        │
CLI (src/cli) ── same RPC ──────────────┘
Mobile (mobile/) ── relay + E2EE ───────┘
Cloud (cloud/) ── relay, push ──────────┘
```

## Trust boundaries

1. **Renderer → main (preload IPC).** `window.api` bridges call `ipcRenderer.invoke`
   on `domain:verb` channels; main validates the sender before acting
   (`src/main/ipc/ui.ts`, per-surface trust modules).
2. **Client → host (RPC).** Every host operation is a method with a zod schema, a
   `permission` and a `share` scope; transports are a local socket/pipe (mode 0600) or the relay websocket.
3. **Main → OS.** Secrets through `SecretStore`, files inside authorized roots
   (`resolveAuthorizedPath`), processes through the PTY host or explicit spawn
   wrappers.
4. **Plugin/guest frames.** Isolated `<webview>` partitions with default-deny
   permission handlers and per-document CSP.

## Where state lives

- `userData/profiles/<id>/profile-state.db` - authoritative profile state
  (SQLite, versioned migrations). Writes go through the writer thread.
- Rebuildable caches (versioned cache databases, `orca-github-cache.json`).
- Other apps' databases are read-only in a worker.

## What a change usually touches

| Change               | Main files                                                    | Verification               |
| -------------------- | ------------------------------------------------------------- | -------------------------- |
| New user-facing copy | domain doc `localization.md`                                  | catalog + coverage checks  |
| New RPC method       | method, registry, zod params, regenerated catalog, capability | typecheck, protocol review |
| New agent provider   | `TuiAgent` union and every exhaustive table                   | launch smoke test          |
| New UI surface       | `components/ui` primitives, settings frame                    | fixtures + screenshots     |
| New setting          | settings schema, UI row, persistence                          | app restart                |
| Remote support       | capability, mobile allowlist, host client                     | SSH/WSL run                |

## Reading order for a new task

1. `python3 scripts/knowledge_router.py --query "<task>"` or `--path <file>`.
2. Read the returned domain docs.
3. Read `AGENTS.md` before running any gate.
4. Only then open the code, starting from the paths in the doc frontmatter.

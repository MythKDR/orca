---
domain: app-architecture
title: Process layout, IPC and RPC boundaries
when: Adding a feature that crosses main, preload, renderer, the CLI or a remote host; deciding where a new module belongs.
paths:
  - 'src/main/index.ts'
  - 'src/main/core-desktop/**'
  - 'src/main/backend/**'
  - 'src/main/ipc/**'
  - 'src/main/runtime/rpc/**'
  - 'src/preload/**'
  - 'src/shared/rpc-contract/**'
  - 'electron.vite.config.ts'
  - 'config/build-plugins/**'
  - 'config/scripts/desktop-build/**'
keywords:
  - 'architecture'
  - 'process'
  - 'IPC'
  - 'RPC'
  - 'preload'
  - 'renderer'
  - 'main'
  - 'cli'
  - 'boundary'
---

# Process layout, IPC and RPC boundaries

## Purpose

Orca is an Electron desktop app plus a host server, a CLI, a web client, a
mobile app and a cloud relay. This doc maps the processes, the two ways they
talk (preload IPC and host RPC), and the rules that keep a change from crossing
a boundary it should not.

## Key decisions

- Main process entry is `src/main/index.ts`; Rollup entry points (main, daemon,
  backend, plugin host, foreign SQLite reader, workers) are declared in
  `config/build-plugins/main-build-entry-points.ts` and built to `out/main/*.js`
  as CJS by `electron.vite.config.ts`.
- Desktop core (Store + runtime service + RPC dispatcher) is composed in main by
  `composeDesktopCore` in `src/main/core-desktop/desktop-core-composition.ts`.
  An internal switch (`ORCA_DESKTOP_CORE_OWNER=main|backend`) can move it to a
  utility process (`src/main/backend-desktop/backend-supervisor-child.ts`,
  `src/main/backend/backend-entry.ts`); default is main.
- Separate entry points exist for the terminal daemon
  (`src/main/daemon/daemon-entry.ts`) and the host server (`src/main/orcad/main.ts`).
  They are not "the app" and must stay startable headlessly.
- Renderer HTML entries are `src/renderer/index.html`, `popout.html`,
  `space.html` and `web-index.html`; the web client swaps `window.api` for
  `src/renderer/src/web/web-preload-api.ts`, which implements the same
  `PreloadApi` type.
- Preload is the only bridge: `src/preload/index.ts` exposes `window.api`, the
  bridges live in `src/preload/api/**` and the contract in
  `src/preload/api-types.ts`.
- Preload IPC channels follow `domain:verb` string literals
  (`fs:readFileChunk`, `worktrees:create`, `runtime:call`) implemented with
  `ipcRenderer.invoke`; handlers are registered in `src/main/ipc/**` through
  `register-core-handlers` and lazy handler groups. There is no central enum:
  channels are grouped constants per domain where one exists.
- Host and remote operations never travel over preload IPC. They go through the
  host JSON-RPC layer: renderer `src/renderer/src/runtime/rpc/calls/runtime-rpc-call.ts`
  → `window.api.runtime.call` → channel `runtime:call` → server methods defined
  with `defineMethod`/`defineStreamingMethod` in
  `src/main/runtime/rpc/methods/**`, registered in `rpc-method-registry.ts` and
  dispatched by `src/main/runtime/rpc/dispatcher.ts`.
- RPC methods must declare `permission` (`workspace`, `desktop-control`,
  `accounts-admin`, `settings-write`, `skills-admin`, `pairing-admin`,
  `host-admin`, `device-self`) and `share` scope; the permission table is
  `src/main/runtime/rpc/callers/rpc-method-permission.ts`. A paired device only
  gets `RUNTIME_DEVICE_GRANTS`.
- Method parameters are zod schemas under `src/shared/rpc-contract/**`, and the
  generated catalog `src/shared/rpc-contract/rpc-params-catalog.generated.ts` is
  produced by `generate-rpc-params-catalog.mjs` and verified in lint. Never edit
  the generated file by hand.
- Transports: NDJSON over a Unix socket or Windows pipe with mode 0600
  (`src/main/runtime/rpc/transports/unix-socket-transport.ts`) and relay
  websocket (`relay-transport.ts`). `src/shared/remote-runtime/protocol/protocol-version.ts`
  defines `RUNTIME_PROTOCOL_VERSION` and the minimum compatible versions.

## Gotchas

- `contextIsolation: true`, `sandbox: true` and a self-contained CJS preload are
  not optional: the preload may import only `electron` and browser-safe builtins
  (enforced by `config/scripts/desktop-build/output-contracts/sandbox-preload-imports.mjs`).
  A dynamic `import()` or a Node API in preload breaks the packaged build, not dev.
- Adding a channel usually means three edits: the bridge, the handler
  registration, and the `PreloadApi` type. Missing the type compiles locally and
  fails typecheck in another project.
- Adding an RPC method means: method file + registry entry + zod schema +
  regenerated params catalog + capability advertisement when the method is not
  universally available. Remote-capable features that skip the capability step
  will be called against older hosts and fail at runtime.
- A protocol change that removes a method, adds a required parameter, changes
  units, nullability or framing requires a version bump. Purely additive methods
  and ignorable events do not. Never require equal app versions on both ends.
- Renderer must not touch `node:fs` or spawn processes directly: file and
  process work belongs to the host through RPC so SSH and WSL keep working.
- Trust checks are per entry point: sender trust for UI IPC
  (`src/main/ipc/ui.ts`), browser frames (`browser-renderer-trust.ts`), clipboard
  (`clipboard-ipc-sender-trust.ts`). A new privileged surface needs its own trust
  decision, not a copy of an unrelated one.

## Related domains

- [electron-main.md](electron-main.md) — main-process services and windowing.
- [remote-hosts.md](remote-hosts.md) — the host/RPC model in depth.
- [persistence-settings.md](persistence-settings.md) — where state lives.
- [build-and-test.md](build-and-test.md) — build entry points and gates.

---
domain: remote-hosts
title: Remote hosts, runtime environments and host-capability parity
when: Adding a feature that must work over SSH, WSL, a paired Orca server, the web client or mobile; changing runtime RPC, capabilities or host state.
paths:
  - 'src/main/ssh/**'
  - 'src/main/managed-server/**'
  - 'src/main/server/**'
  - 'src/main/wsl/**'
  - 'src/main/runtime/rpc/**'
  - 'src/shared/remote-runtime/**'
  - 'src/shared/execution-host/**'
  - 'src/renderer/src/runtime/hosts/**'
  - 'src/renderer/src/web/**'
  - 'cloud/**'
keywords:
  - 'remote'
  - 'SSH'
  - 'WSL'
  - 'host'
  - 'runtime'
  - 'pairing'
  - 'relay'
  - 'capability'
  - 'protocol version'
  - 'web client'
---

# Remote hosts, runtime environments and host-capability parity

## Purpose

Orca works against local repositories, remote servers and SSH worktrees. This
doc explains how hosts are modelled, what a remote-capable change must touch,
and which compatibility rules keep old and new hosts talking.

## Key decisions

- `ExecutionHostId` is `local`, `ssh:<target>` or `runtime:<envId>`
  (`src/shared/execution-host/execution-host.ts`). Nested SSH behind a server is
  not expressible as an id: use `HostAuthority`/`HostRef`
  (`src/shared/execution-host/host-authority.ts`).
- Host kinds are `network`, `ssh` and `wsl`
  (`src/shared/remote-runtime/host-catalog/runtime-environment-host-kind.ts`).
  Managed servers are installed, updated and rolled back by
  `src/main/managed-server/**`; lifecycle state is
  `src/shared/remote-runtime/orcad-lifecycle/**`.
- All host work is RPC, not IPC: methods under
  `src/main/runtime/rpc/methods/**`, schemas under
  `src/shared/rpc-contract/**`, generated catalog
  `rpc-params-catalog.generated.ts`.
- A remote-capable feature touches six places: the RPC method and registry, the
  zod params schema plus regenerated catalog, a capability constant
  (`src/shared/remote-runtime/protocol/*-runtime-capabilities.ts`) advertised in
  `src/main/runtime/hosts/runtime-status.ts`, the mobile method allowlist
  (`src/main/runtime/rpc/server/runtime-rpc-mobile-method-routing.ts`) when
  mobile may call it, and a host-aware renderer client under
  `src/renderer/src/runtime/hosts/**`.
- `src/shared/remote-runtime/protocol/protocol-version.ts` is the compatibility
  contract: bump on removed methods, new required parameters, changed units,
  nullability, framing or auth. Additive methods and ignorable events do not
  bump. Never demand equal app versions on both sides.
- The web client is the same renderer with a different API implementation
  (`src/renderer/src/web/web-preload-api.ts`); mobile connects through the relay
  contract (`cloud/packages/relay-contract`) and pairing/E2EE under
  `src/shared/remote-runtime/pairing` and `.../e2ee`.
- Guard rails that exist because boundaries broke before:
  `check:process-host-imports`, `check:import-boundaries`,
  `check:compat-boundary-imports`, `check:legacy-relay-fence-ratchet`,
  `check:daemon-protocol-crossing`, `check:runtime-launcher-protocol-ratchet`.

## Gotchas

- Never assume a file, process, credential, shell or network path is local. The
  renderer must ask the host, even for "obvious" operations like resolving a
  path or listing a directory.
- A new RPC method that is not advertised as a capability will be called against
  older hosts and fail at runtime instead of degrading. Advertise and gate.
- The legacy SSH relay bridge (`src/main/ssh/legacy-relay`) exists only for
  terminals from older hosts; the fence ratchet blocks new code from using it.
- Relay transport is websocket over the cloud relay; local transport is a Unix
  socket/pipe with mode 0600. Code that assumes "the RPC socket is local" breaks
  the web client.
- Pairing state lives in files, and a paired device only receives
  `RUNTIME_DEVICE_GRANTS`: a method without a `share`/`permission` decision is
  invisible to mobile.
- WSL argv must go through `buildWslExecArgs`/`buildWslCapturedLoginShellCommand`;
  hand-built argument strings break quoting and login-shell behavior.

## Related domains

- [app-architecture.md](app-architecture.md) — transport and dispatcher.
- [terminals-pty.md](terminals-pty.md) — remote PTY ids and ownership.
- [persistence-settings.md](persistence-settings.md) — host catalogs on disk.
- [build-and-test.md](build-and-test.md) — boundary checks.

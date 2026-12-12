---
domain: terminals-pty
title: Terminals, PTY ownership and the terminal daemon
when: Touching terminal creation, attach/restore, shell integration, scrollback, terminal config import or the daemon endpoint.
paths:
  - 'src/main/pty/**'
  - 'src/main/daemon/**'
  - 'src/renderer/src/components/terminal/**'
  - 'src/main/terminal-config-import/**'
  - 'src/main/ghostty/**'
  - 'src/main/kitty/**'
  - 'src/main/warp-themes/**'
  - 'src/shared/terminal/**'
keywords:
  - 'terminal'
  - 'pty'
  - 'daemon'
  - 'shell'
  - 'xterm'
  - 'scrollback'
  - 'ghostty'
  - 'kitty'
  - 'OSC 133'
---

# Terminals, PTY ownership and the terminal daemon

## Purpose

Terminals are the app's primary work surface and the most stateful part of it:
processes outlive windows, survive updates and may live on another machine. This
doc records the ownership model and the shell-integration contracts.

## Key decisions

- PTYs belong to a background daemon that outlives the window and app updates.
  `createOrAttach` takes a stable `sessionId` and returns
  `isNew`/`snapshot`/`incarnationId`
  (`src/main/daemon/terminal-host/terminal-host-session-create.ts`). Respawning
  the same id waits for teardown first.
- The daemon endpoint is published by the daemon only, with a single `rename`,
  and only after the previous owner is proven dead. "Cannot tell" is not "dead",
  and no actor removes a name it did not create
  (`src/main/daemon/AGENTS.md`,
  `src/main/daemon/endpoint/publication/daemon-endpoint-ownership.ts`). On
  shutdown the endpoint name is left in place.
- The PTY backend is a Rust terminal host with a node-pty fallback
  (`src/main/pty/rust-pty-host/pty-backend.ts`, `node-pty` in `package.json`).
- Remote PTY ids encode the host (`ssh:<target>@@<relayId>`); a local process
  serves only local PTYs and never silently falls back to local for a remote id
  (`src/main/ipc/pty/provider/registry.ts`,
  `src/shared/remote-runtime/ssh/ssh-pty-id.ts`).
- Claiming a PTY for an agent session requires the claim, the surface binding and
  a proven owner (`src/main/daemon/terminal-host/terminal-host-agent-session-claim.ts`,
  `src/shared/agent-session/lifecycle/leases/claimed-agent-pty-owner.ts`).
- Pane identity is a durable layout UUID; `paneKey` is `tabId:leaf` and renderer
  numeric pane ids are transient (`src/shared/workspace-layout/stable-pane-id.ts`).
- Shell integration uses OSC 133 (prompt start/command/mark) and OSC 7 (cwd
  report). Commands and agent prompts wait for the shell-ready barrier and a
  prompt marker (`session-shell-ready-barrier.ts`, `shell-cwd-report.ts`,
  `powershell-osc133-bootstrap.ts`).
- Remote terminal creation is idempotent per `clientMutationId`
  (`remote-runtime-terminal-create-idempotency.ts`).
- Terminal config import is one pipeline - discover, parse, map, preview - with
  importers for Ghostty, Kitty and Warp themes
  (`src/main/terminal-config-import/preview.ts`).
- The renderer uses xterm.js 6.1 with addons; components live in
  `src/renderer/src/components/terminal/**` and history/scrollback in
  `src/main/pty/history/` and `src/main/pty/scrollback/`.

## Gotchas

- Deleting or recreating the endpoint socket breaks every running terminal: the
  daemon is the single owner by design.
- Reusing a PTY id without waiting for teardown produces two processes on one id
  and duplicated output.
- A remote PTY id must never be resolved locally. The symptom is a terminal that
  "works" but shows the wrong machine.
- Sending a command before the shell-ready barrier loses it into the shell's
  startup output; the barrier exists because prompt injection raced startup.
- Numeric pane ids are not stable across restoration - persist the layout UUID.
- Import previews must run before applying: a bad map rewrites the user's
  terminal theme silently.
- On macOS the daemon runs from a signed helper app copy; changing its identity
  resets TCC and Local Network grants (see `electron-main.md`).

## Related domains

- [agent-sessions.md](agent-sessions.md) — who may claim a PTY.
- [remote-hosts.md](remote-hosts.md) — remote terminal transport.
- [platform-native.md](platform-native.md) — the Rust terminal host.

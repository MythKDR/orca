---
domain: agent-sessions
title: Agent launch, provider contracts and structured chat
when: Adding an agent provider, changing how a prompt reaches an agent, or touching native chat sessions, leases, transcripts or model catalogs.
paths:
  - 'src/main/agent-launch/**'
  - 'src/main/acp/**'
  - 'src/main/native-chat/**'
  - 'src/main/managed-agent-cli/**'
  - 'src/shared/agent-launch/**'
  - 'src/shared/agent-session/**'
  - 'src/shared/agent-status/**'
  - 'src/shared/program-status/**'
  - 'src/main/claude/**'
  - 'src/main/codex/**'
keywords:
  - 'agent'
  - 'provider'
  - 'claude'
  - 'codex'
  - 'acp'
  - 'native chat'
  - 'prompt'
  - 'lease'
  - 'transcript'
  - 'TUI'
---

# Agent launch, provider contracts and structured chat

## Purpose

Orca launches and drives external coding agents. This doc covers the single
launch intent used by every surface, the provider-neutral structured-chat
contract, and what registering a new provider actually requires.

## Key decisions

- One launch entry point: RPC `agent.launch`/`agent.launchReplay`
  (`src/main/runtime/rpc/methods/agent-launch/agent-launch.ts`, params in
  `src/shared/rpc-contract/agent-launch/agent-launch-params.ts`). Desktop,
  mobile, CLI and orchestration share one intent
  (`src/shared/agent-launch/contracts/agent-launch-intent.ts`); the host picks
  chat vs terminal (`src/main/agent-launch/agent-launch-mode.ts`) and reports the
  actual surface plus prompt disposal.
- Delivery is at-most-once: an operation id plus fingerprint
  (`src/shared/agent-launch/contracts/agent-launch-operation.ts`) protects
  against duplicate launches and duplicate turns.
- Structured chat is allowed only for registered agents
  (`REGISTERED_STRUCTURED_AGENTS` from `STRUCTURED_AGENT_RUNTIME_METADATA` in
  `src/main/agent-launch/agent-launch-support-place.ts`). Anything else, or a
  cwd outside the workspace, falls back to the terminal.
- Terminal providers are described declaratively: detect/launch command, prompt
  injection mode (argv, stdin after start, flag prompt), separators, draft-prompt
  flag/env, paste-ready signal, trust preflight and newline keybindings
  (`src/shared/agent-launch/catalog/tui-agent-config.ts`). Prompt delivery lives
  in `src/main/agent-launch/agent-launch-prompt-delivery.ts`.
- Trust is written before spawning the agent
  (`src/main/agent-launch/trust/agent-workspace-trust.ts`); minimum CLI versions
  are enforced from `src/main/agent-launch/preflight/agent-cli-minimum-version.ts`.
- Structured providers implement `StructuredAgentDefinition` and
  `StructuredAgentSessionAdapter`
  (`src/main/native-chat/agent-session-wire/providers/`): capabilities, model
  catalog, account home, transcript import/history, rewind and MCP. The host owns
  the journal and the lease authority; an adapter never invents delivery
  certainty.
- Implementations: Claude through the Agent SDK stream-json transport
  (`src/main/claude/claude-stream-json-connection.ts`), Codex through app-server
  NDJSON (`src/main/codex/app-server/`), ACP providers through
  `ACP_LAUNCH_SPECS` (`src/main/acp/launch/acp-launch-registry.ts`) over the
  JSON-RPC peer in `src/main/acp/transport/acp-json-rpc-peer.ts`.
- Terminal agent status is driven by managed hooks plus OSC 7501, with hooks
  taking priority (`src/main/agent-hooks/README.md`,
  `src/shared/program-status/agent-status-projector.ts`).

## Gotchas

- Registering a provider is not one file. The `TuiAgent` union
  (`src/shared/agent-launch/catalog/tui-agent.ts`) has exhaustive
  `Record<TuiAgent, ...>` tables that must be extended together:
  `tui-agent-config.ts`, `tui-agent-display-names.ts`,
  `src/shared/agent-status/identity/agent-kind.ts`,
  `src/shared/agent-launch/permissions/tui-agent-permissions.ts`,
  `src/shared/agent-launch/choices/agent-launch-permission-updates.ts`. Missing
  one compiles until the switch hits the new value at runtime.
- Hook normalization (`src/shared/agent-hook-listener/provider-dispatch.ts` plus
  `providers/<agent>/`) and the managed hook registry
  (`src/main/agent-hooks/installation/managed-agent-hook-registry.ts`) are
  separate integration points from launch; a provider without them shows no
  status.
- Only one writer may own a provider session. Lease adjudication is fail-closed
  (`src/shared/agent-session/lifecycle/leases/agent-session-lease-adjudication.ts`);
  a second attach must wait, not write.
- Journal migrations are data-loss sensitive: a bad migration corrupts chat
  history, and rewind/checkpoints depend on journal integrity.
- If delivery is uncertain, record it as uncertain. Retrying silently duplicates
  a turn; the operation ledger exists exactly for that case.
- WSL and SSH sessions stay terminal-backed; do not assume structured chat is
  available just because the agent is registered.

## Related domains

- [terminals-pty.md](terminals-pty.md) — terminal transport and PTY ownership.
- [bots-automations.md](bots-automations.md) — unattended runs on top of launch.
- [remote-hosts.md](remote-hosts.md) — capability gating for remote hosts.

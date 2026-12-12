---
domain: plugins-skills-mcp
title: Plugins, skills and MCP servers
when: Adding or changing a plugin capability, an isolated plugin frame, a bundled skill, or how MCP servers are launched and scoped.
paths:
  - 'src/main/plugins/**'
  - 'src/shared/plugins/**'
  - 'src/main/skills/**'
  - 'src/shared/skills/**'
  - 'src/main/mcp-servers/**'
  - 'skills/**'
  - 'skill-guides/**'
  - 'skill-stubs/**'
  - 'docs/reference/plugin-*.md'
keywords:
  - 'plugin'
  - 'extension'
  - 'skill'
  - 'MCP'
  - 'manifest'
  - 'sandbox'
  - 'isolated frame'
  - 'capability'
---

# Plugins, skills and MCP servers

## Purpose

Three extension surfaces with different trust models: plugins (third-party UI
and commands), skills (agent instructions) and MCP servers (tools an agent can
call). This doc records the trust boundaries a change must not erode.

## Key decisions

- A plugin is a folder with `orca-plugin.json` (manifest v2) and an execution
  profile - `data`, `declarative`, `sandboxed-ui` or `trusted-worker`. Higher
  profiles get more power and require stricter consent. Publisher comes from the
  repository owner; install id is `<publisher>.<id>`.
- Contributions include panels, commands, events, hooks, keybindings, themes,
  syntaxes, custom editors, settings, status bar items and `mcpServers`. The
  manifest schema is generated (`pnpm generate:plugin-schemas`) and validated
  (`pnpm validate:plugin`); docs: `docs/reference/plugin-authoring.md`,
  `plugin-manifest.md`, `plugin-host-api.md`.
- Isolated frames are real isolation, not styling: `<webview>` with partition
  `persist:orca-plugin-<hash>`, origin `orca-plugin-frame://<key>/…`, network
  filtered at session level, CSP in every document, storage cleared on
  uninstall, and permission handlers that deny by default
  (`src/main/plugins/panels/guest-isolation/plugin-frame-isolation.ts`,
  `docs/reference/plugin-isolated-frames.md`).
- Capabilities are a closed list
  (`src/shared/plugins/capabilities/plugin-capabilities.ts`), granted only with
  user consent, with strict parameters and an audit log for mutations.
- Secrets are only `secrets:own`; the manifest is public, so it never holds
  secrets or headers. Plugin MCP servers take `url` or `command`+`args`+`env`,
  no headers, at most 16 per plugin
  (`src/shared/plugins/contributions/plugin-mcp-server-contribution.ts`).
- Skills are folders with `SKILL.md` (YAML `name`/`description`). The repository
  ships hybrid discovery stubs: `skills/<name>/SKILL.md` plus full guides under
  `skill-guides/<name>/` and shared blocks in `skill-stubs/_shared`; generation
  and verification run in lint (`pnpm verify:bundled-skill-guides`).
- MCP servers are configured once per host in Settings and applied to new agent
  sessions on that host (`src/main/mcp-servers/session-mcp-launch.ts`). Orca owns
  parameters and secrets; repository `.mcp.json`/`.cursor/mcp.json` stay
  read-only.

## Gotchas

- Never widen a permission handler "temporarily": every plugin frame denies by
  default and a permissive default leaks the host to untrusted UI.
- A plugin frame that loads a remote script without adding its origin to the CSP
  fails silently (blank panel) instead of erroring visibly.
- Removing a plugin must clear its partition and storage; leftover storage makes
  a reinstall inherit stale state.
- Manifest limits (number of contributions, size) are strict schema rules; a
  manifest that validates locally can still be rejected by the published schema.
- A skill is instructions, not code: it cannot rely on runtime APIs that the
  target agent does not have. Bundled guides must be regenerated, not hand-edited
  in place.
- MCP servers are per host; a server configured on the desktop is not available
  on an SSH workspace until configured there. Do not fall back to local.
- Plugin language packs cannot override protected security copy (see
  `localization.md`).

## Related domains

- [electron-main.md](electron-main.md) — window/webview security.
- [agent-sessions.md](agent-sessions.md) — sessions these tools run in.
- [localization.md](localization.md) — plugin language packs.

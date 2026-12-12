# Orca knowledge layer

Single entry point for AI agents working on this repository: Claude Code, Codex,
Crush/DeepSeek-class models and other harnesses. The layer is not tied to one
harness: domain docs are plain Markdown, routing is stdlib Python.

**Route first, read second.** Do not read the whole `docs/` tree and do not load
the entire layer into context.

```bash
python3 scripts/knowledge_router.py --query "localization catalog"
python3 scripts/knowledge_router.py --path src/renderer/src/i18n/i18n.ts
python3 scripts/knowledge_router.py --paths src/main/pty/pty.ts src/main/git/worktrees
python3 scripts/knowledge_router.py --list
python3 scripts/knowledge_router.py --validate
```

If no exact domain exists, start with this page, then `_gaps.md`, then
`AGENTS.md` and `docs/` as the deep reference.

## How the layer is built

- `docs/knowledge_layer/domains/*.md` - canonical domain docs with frontmatter
  (`domain`, `title`, `when`, `paths`, `keywords`).
- `.claude/rules/<domain>.md` - symlinks to the canonical docs for Claude Code
  (auto-loaded by `paths:`). For Codex and Crush they are the same files.
- `scripts/knowledge_router.py` - select docs by path or query, and validate the
  layout.
- `scripts/knowledge_hook.py` plus `.crushrc` / `.codex/hooks.json` - deliver
  docs into Crush/Codex through hooks (the first edit is stopped once).
- `docs/knowledge_layer/_architecture-overview.md` - the overall map.
- `docs/knowledge_layer/_gaps.md` - gaps registry.
- `docs/knowledge_layer/_model-adapters.md` - how each model uses the layer.
- `docs/knowledge_layer/CONTRIBUTING.md` - rules for maintaining the layer.

## Domain map

| Domain                  | Read when                                                                     | Document                                                                   |
| ----------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Process layout, IPC/RPC | Adding a feature across main/preload/renderer/CLI, choosing a module boundary | [app-architecture.md](domains/app-architecture.md)                         |
| Electron main           | Windows, menus, dialogs, secrets, updates, crash reporting                    | [electron-main.md](domains/electron-main.md)                               |
| Renderer UI             | Components, settings panes, design tokens, fixtures, screenshots              | [renderer-ui.md](domains/renderer-ui.md)                                   |
| Localization            | Adding or changing user-facing copy, catalogs, plurals, language switching    | [localization.md](domains/localization.md)                                 |
| Agent sessions          | Agent providers, prompt delivery, native chat, leases, transcripts            | [agent-sessions.md](domains/agent-sessions.md)                             |
| Terminals and PTY       | Terminal creation, attach/restore, shell integration, daemon endpoint         | [terminals-pty.md](domains/terminals-pty.md)                               |
| Workspaces and git      | Worktrees, folder workspaces, setup hooks, source-control review              | [git-worktrees-source-control.md](domains/git-worktrees-source-control.md) |
| Bots and automations    | Bots, home folders, schedules, event triggers, connectors                     | [bots-automations.md](domains/bots-automations.md)                         |
| Remote hosts            | SSH, WSL, paired servers, web client, capabilities, protocol versions         | [remote-hosts.md](domains/remote-hosts.md)                                 |
| Persistence             | SQLite profile state, migrations, settings storage                            | [persistence-settings.md](domains/persistence-settings.md)                 |
| Plugins, skills, MCP    | Plugin manifest, isolated frames, bundled skills, MCP scoping                 | [plugins-skills-mcp.md](domains/plugins-skills-mcp.md)                     |
| Platform and native     | macOS/Windows/Linux rules, native helpers, TCC, packaging                     | [platform-native.md](domains/platform-native.md)                           |
| Build and test          | Gates, ratchets, test policy, golden journeys                                 | [build-and-test.md](domains/build-and-test.md)                             |
| Knowledge layer         | Delivery mechanics: router, hooks, adapters, validation                       | [knowledge-layer.md](domains/knowledge-layer.md)                           |

## Models and harnesses

- **Claude Code** reads `AGENTS.md` and auto-loads `.claude/rules/**` by
  `paths:`. The always-on pointer is `.claude/rules/_knowledge-layer.md`.
- **Codex** reads `AGENTS.md`; there is no `paths:` auto-load, so route with the
  script and read the selected docs.
- **Crush / DeepSeek-class models** read `AGENTS.md`; `paths:` is not
  auto-loaded. Run `scripts/knowledge_router.py`, read only the returned docs,
  and fall back to `_gaps.md`. The skill
  `.agents/skills/orca-knowledge-layer/SKILL.md` describes the same route.
- **Other models** behave like Crush: `AGENTS.md` → router → domain doc.

More: [_model-adapters.md](_model-adapters.md).

## Rules

1. New knowledge goes into a domain doc, not into an agent's private memory and
   not into chat.
2. A doc is at most 500 lines; required sections are "Purpose",
   "Key decisions", "Gotchas", "Related domains".
3. After a behavior change, update the doc and run `--validate`.
4. Ephemeral tasks belong to the todo/plan, not to the layer.
5. Do not duplicate code or field-level database details; write WHY and gotchas.

## Quick links

- [Architecture overview](_architecture-overview.md)
- [Gaps](_gaps.md)
- [How to maintain the layer](CONTRIBUTING.md)
- [Model adapters](_model-adapters.md)
- `AGENTS.md` - always-on repo rules (focus, checks, design system, footguns).

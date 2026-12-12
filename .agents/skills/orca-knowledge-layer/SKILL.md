---
name: orca-knowledge-layer
description: 'Use before any task in the Orca repository: routes the task to the project knowledge layer (docs/knowledge_layer) by path or query. Use when you need architecture, invariants, build/test commands, localization rules, remote-host constraints, or are unsure which docs to read. Works for Claude, Codex, Crush/DeepSeek-class models and other harnesses.'
---

# Orca knowledge layer

This skill is a route to project knowledge, not a copy of it. Canonical docs
live in `docs/knowledge_layer/domains/`. `AGENTS.md` is the repo's always-on
rule sheet; do not read the whole repository to find context.

## When to use

- Before editing code in Orca: understand the domain and its invariants first.
- When the task touches localization, the renderer UI, Electron main, agent
  sessions, terminals, git/worktrees, remote hosts, plugins/skills/MCP, build
  or test gates, or platform-specific code.
- When you are unsure which file or document to read.

## Route

```bash
python3 scripts/knowledge_router.py --query "<short task>"
python3 scripts/knowledge_router.py --path src/renderer/src/i18n/i18n.ts
python3 scripts/knowledge_router.py --paths src/main/pty/pty.ts src/main/git/git.ts
python3 scripts/knowledge_router.py --list
```

Read only the returned docs. If no domain matches:

1. `docs/knowledge_layer/_index.md` - the map.
2. `docs/knowledge_layer/_gaps.md` - known gaps.
3. `AGENTS.md` and `docs/` for the deep reference.

## After changing behavior

1. Update the matching `docs/knowledge_layer/domains/*.md`.
2. If the knowledge is new and no domain exists, create a doc using the
   template in `docs/knowledge_layer/CONTRIBUTING.md`.
3. Run `python3 scripts/knowledge_router.py --validate`.

## Hook delivery

`.crushrc` and `.codex/hooks.json` stop the first edit of a documented path
once and list the docs; `PostToolUse(view)` returns them as context. Disable
with `ORCA_KB_HOOKS_DISABLE=1`. Details:
`docs/knowledge_layer/_model-adapters.md`.

Domain docs are capped at 500 lines. If a task spans several domains, read the
2-3 docs the router returns, not the whole catalog.

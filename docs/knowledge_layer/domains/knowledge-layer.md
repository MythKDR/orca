---
domain: knowledge-layer
title: Knowledge-layer delivery: router, hooks and model adapters
when: Changing the knowledge layer itself - knowledge_router/knowledge_hook, .crushrc, .codex/hooks.json, .claude/rules symlinks or AGENTS.md pointers.
paths:
  - "docs/knowledge_layer/**"
  - ".claude/rules/**"
  - ".agents/skills/**"
  - ".crushrc"
  - ".codex/**"
  - "scripts/knowledge_router.py"
  - "scripts/knowledge_hook.py"
  - "scripts/knowledge_hook.sh"
  - "AGENTS.md"
keywords:
  - "knowledge layer"
  - "layer"
  - "router"
  - "hook"
  - "crushrc"
  - "codex"
  - "crush"
  - "deny"
  - "adapter"
  - "documentation"
---

# Knowledge-layer delivery: router, hooks and model adapters

## Purpose

How project knowledge reaches an agent working in this repository: Claude Code
auto-loads `.claude/rules/**` by `paths:`, while Crush and Codex receive domain
docs from `scripts/knowledge_hook.py` through project hooks. The layer is
model-independent: canonical docs are plain Markdown, routing is stdlib Python.

## Key decisions

- One source of truth per domain: `docs/knowledge_layer/domains/<domain>.md`.
  `.claude/rules/<domain>.md` is a symlink, never a copy.
- The hook stops the first edit of a documented path exactly once and lists the
  docs; the repeated edit passes. The goal is to make reading the doc cheaper
  than ignoring it, not to police the agent.
- Hooks are fail-open: any exception, missing `python3`, or timeout returns 0
  so an edit is never blocked by documentation machinery.
- `AGENTS.md` stays short and points at the router; the deep reference is the
  domain catalog, not a giant instruction file.
- `_gaps.md` is a first-class file: an undocumented domain is a tracked gap, not
  an excuse to read the whole repository.

## Gotchas

- `scripts/knowledge_hook.sh` translates the private exit code 10 into the
  client deny code 2. Changing that mapping without changing
  `knowledge_hook.py` breaks the deny path silently (the edit is allowed and
  the docs are lost).
- Marks ("this doc was already shown") live in
  `ORCA_KB_STATE_DIR`/`~/Library/Caches/orca-kb` and are keyed by session and
  agent hash. A long-lived session that already saw a doc will not be told
  again until `PostCompact` resets it; that is intended.
- `--validate` enforces the layout: required frontmatter, required sections,
  the 500-line cap, the symlink, and the `_index.md` link. A doc that is not
  indexed is invisible to the router's users.
- Windows/CRLF: the frontmatter parser strips `\r` for titles but pattern
  matching uses POSIX separators; always write paths with `/`.
- Do not put secrets, ticket numbers, or line numbers in docs: they drift and
  turn into maintenance work.

## Related domains

- [localization.md](localization.md) — the pipeline this layer documents.
- [build-and-test.md](build-and-test.md) — gates that run on the same paths.

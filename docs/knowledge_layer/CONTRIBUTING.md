# Maintaining the knowledge layer

The knowledge layer is documentation tuned for AI agents (and readable by
humans). Every line has to pass one test: _if it were removed, would an agent
start making mistakes or doing unnecessary work?_ If not, it is not knowledge,
it is a summary.

## What to write

- WHY a decision was made, not how the code is shaped.
- Non-obvious hazards that already broke something.
- Cross-cutting dependencies and load-bearing invariants.
- Product rules and domain vocabulary an agent cannot guess from code.
- Exact commands only where a wrong command is expensive (build, test, gates).

## What not to write

- Code patterns and restatements of the implementation: the agent reads code.
- Full database schemas or field lists without a reason.
- Step-by-step tutorials and plans (those belong to the task, not the layer).
- Ephemeral notes, PR numbers, "today we changed X".
- Secrets, tokens, customer data.

## Domain doc format

```markdown
---
domain: <id>
title: <short name>
when: <when to read it, one line>
paths:
  - 'src/main/...'
keywords:
  - 'word'
---

# <name>

## Purpose

## Key decisions

## Gotchas

## Related domains
```

Requirements:

- 500 lines maximum per document.
- Required sections: `Purpose`, `Key decisions`, `Gotchas`, `Related domains`.
- `domain` is unique; `paths` and `keywords` are non-empty.
- Canonical file: `docs/knowledge_layer/domains/<domain>.md`.
- `.claude/rules/<domain>.md` is a symlink to the canonical file (Claude Code
  auto-loads it through `paths:`).
- Add the document to `_index.md`; close the matching entry in `_gaps.md`.

## Process

1. Run `python3 scripts/knowledge_router.py --query "<task>"` or
   `--path <file>`; find the existing domain instead of inventing a new one.
2. Update the domain or create a new one from the template above.
3. Add the `.claude/rules/<domain>.md` symlink.
4. Update `_index.md`; update `_gaps.md` when a gap closes or opens.
5. Run `python3 scripts/knowledge_router.py --validate`.
6. If you changed delivery mechanics, update `.crushrc`, `.codex/hooks.json`
   and `_model-adapters.md`, then re-run the hook with a sample payload.
7. Run the project gates that your change touches (`pnpm check:changed`).

## Quality rules

- Do not duplicate one invariant in three docs: link instead.
- If a doc grows past 500 lines, split it into sub-docs and index them.
- When a detail drifts (a flag, a line number, an exact command), reduce it to
  the meaning instead of correcting it a third time.
- Models differ: write the doc so it helps without `paths:` auto-loading.
  Claude gets `paths:`, Codex/Crush get the router.

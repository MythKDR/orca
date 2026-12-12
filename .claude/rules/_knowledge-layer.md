# Orca knowledge layer

Before a task in this repository:

1. Run the router:
   `python3 scripts/knowledge_router.py --query "<task>"`
   or `--path <file>` / `--paths <files>`.
2. Read only the docs it returns from `docs/knowledge_layer/domains/`.
3. If no domain matches, start with `docs/knowledge_layer/_index.md` and
   `docs/knowledge_layer/_gaps.md`, then `AGENTS.md` and `docs/`.
4. After changing behavior, update the domain doc and run
   `python3 scripts/knowledge_router.py --validate`.

`AGENTS.md` is the always-on rule sheet (focus, checks, design system, footguns).
Domain docs are auto-loaded from `.claude/rules/<domain>.md` (symlinks to the
canonical files). Crush/Codex have no `paths:` auto-load: the router is
mandatory, and `.crushrc` / `.codex/hooks.json` additionally name the docs on
the first edit (hook `scripts/knowledge_hook.py`, kill switch
`ORCA_KB_HOOKS_DISABLE=1`).

How to maintain the layer: `docs/knowledge_layer/CONTRIBUTING.md`.

# Using the knowledge layer from different models and harnesses

The layer is harness-neutral: canonical docs are plain Markdown under
`docs/knowledge_layer/`, routing is stdlib Python. What differs is how each
agent finds and receives the docs.

## Claude Code

- `.claude/rules/<domain>.md` are symlinks to the canonical docs. Claude Code
  auto-loads them through the `paths:` frontmatter, so editing a matching file
  brings the domain knowledge into context.
- `.claude/rules/_knowledge-layer.md` is the always-on pointer: run the router,
  read only what it returns, keep the layer current.
- No hook is required. Do not copy doc bodies into `.claude/rules/`; keep the
  symlink so there is one source of truth.

## Codex

- `AGENTS.md` is read automatically; it points at the router.
- `.codex/hooks.json` installs `PreToolUse` on `apply_patch|Edit|Write` and
  `SessionStart`, calling `scripts/knowledge_hook.sh codex <Event>`.
- The first edit that touches a documented path is stopped once with the list
  of docs; repeating the same edit passes. `SessionStart` with source
  `compact`/`clear` resets the marks.

## Crush / DeepSeek-class models

- `AGENTS.md` is read; `paths:` is not auto-loaded, so the router is mandatory.
- `.crushrc` installs `PreToolUse` on file tools (`edit`, `multiedit`, `write`,
  `lsp_replace_symbol`, `download`), `PostToolUse` on `view`, and
  `PostCompact`, calling `scripts/knowledge_hook.sh crush <Event>`.
- `PostToolUse(view)` returns the docs as context once per session, so reading
  a file is enough to receive them.

## Other agents

Behave like Crush: read `AGENTS.md`, run
`python3 scripts/knowledge_router.py --query "<task>"` (or `--path`), read only
the returned docs, and treat `_gaps.md` as the backlog.

## Kill switches and state

- `ORCA_KB_HOOKS_DISABLE=1` disables every hook without touching config.
- `ORCA_KB_STATE_DIR` overrides the mark directory (default:
  `~/Library/Caches/orca-kb` on macOS, `$XDG_CACHE_HOME/orca-kb` elsewhere).
- `~/Library/Caches/orca-kb/hook.log` (or the XDG equivalent) records every
  hook run with the paths and exit code; it rotates at 256 KB.
- Hook failures are fail-open by design: a crash, a missing `python3`, or a
  timeout lets the edit through.

## Rules for hook changes

1. Keep the hook payload contract: JSON on stdin, JSON or stderr on stdout, exit
   code 2 to block one tool call.
2. Never block on the first failure of the hook itself: wrap in try/except and
   return 0 (`knowledge_hook.py` does this in `run_hook`).
3. Test the deny path with a payload that names a documented path, for example:

```bash
printf '%s' '{"session_id":"s1","cwd":"'"$PWD"'","tool_name":"edit",
  "tool_input":{"file_path":"'"$PWD"'/src/renderer/src/i18n/i18n.ts"}}' \
  | python3 scripts/knowledge_hook.py crush PreToolUse; echo "exit=$?"
```

The first run prints the doc list and exits 10 (client sees 2); the second run
for the same session exits 0.

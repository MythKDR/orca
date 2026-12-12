#!/usr/bin/env python3
"""Deliver the Orca knowledge layer into Crush/Codex through hooks.

Reads a hook event JSON on stdin, finds domain docs for the edited paths and:
- PreToolUse stops the edit once (exit 10 -> client deny 2), listing the docs;
  repeating the same edit passes;
- PostToolUse(view) returns docs as context and marks them shown;
- PostCompact / SessionStart(compact|clear) resets the session marks.

Every error is fail-open: the edit goes through. Kill switch -
ORCA_KB_HOOKS_DISABLE=1. Marks live in ORCA_KB_STATE_DIR or the user cache.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = Path(__file__).resolve().parent
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import knowledge_router as router  # noqa: E402

DENY_EXIT = 10
TEXT_LIMIT = 4000
MARK_TTL_SEC = 7 * 24 * 3600
JOURNAL_MAX_BYTES = 256 * 1024
STATE_DIR_ENV = "ORCA_KB_STATE_DIR"
DISABLE_ENV = "ORCA_KB_HOOKS_DISABLE"

CRUSH_WRITE_TOOLS = frozenset({
    "edit", "multiedit", "write", "lsp_replace_symbol", "download",
})
PATCH_PATH_RE = re.compile(
    r"(?m)^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$"
)
PLAIN_PATH_RE = re.compile(r"^[A-Za-z0-9._@+/-]+$")

DENY_HEADER = (
    "Edit paused once: read the knowledge-layer docs for the files you are "
    "changing first, then repeat the same edit - it will go through:"
)
CONTEXT_HEADER = "Before continuing, read the knowledge-layer docs for the edited files:"
VIEW_HEADER = "Knowledge-layer docs apply to this file - read them before editing:"


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]


def _state_dir(env: dict) -> Path | None:
    raw = env.get(STATE_DIR_ENV, "").strip()
    if raw:
        base = Path(raw)
    else:
        home = Path.home()
        if sys.platform == "darwin":
            base = home / "Library" / "Caches" / "orca-kb"
        else:
            base = Path(env.get("XDG_CACHE_HOME") or (home / ".cache")) / "orca-kb"
    try:
        base.mkdir(parents=True, exist_ok=True, mode=0o700)
    except OSError:
        return None
    return base


def _session_dir(state: Path, client: str, session: str) -> Path:
    return state / "shown" / f"{client}-{_hash(session)}"


def _agent_prefix(agent: str) -> str:
    return "" if not agent else _hash(agent) + "."


def _shown(state: Path | None, client: str, session: str, agent: str) -> set[str]:
    if state is None or not session:
        return set()
    directory = _session_dir(state, client, session)
    try:
        entries = list(directory.iterdir())
    except OSError:
        return set()
    prefix = _agent_prefix(agent)
    return {entry.name[len(prefix):] for entry in entries if entry.name.startswith(prefix)}


def _prune(state: Path | None, now: float) -> None:
    if state is None:
        return
    shown_dir = state / "shown"
    try:
        entries = list(shown_dir.iterdir())
    except OSError:
        return
    for entry in entries:
        try:
            if now - entry.stat().st_mtime > MARK_TTL_SEC:
                for child in entry.iterdir():
                    child.unlink(missing_ok=True)
                entry.rmdir()
        except OSError:
            continue


def _mark(state: Path | None, client: str, session: str, agent: str,
          keys: list[str], now: float) -> bool:
    if state is None or not session:
        return False
    _prune(state, now)
    directory = _session_dir(state, client, session)
    try:
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        prefix = _agent_prefix(agent)
        for key in keys:
            (directory / (prefix + _hash(key))).write_bytes(b"")
        os.utime(directory, (now, now))
    except OSError:
        return False
    return True


def _reset(state: Path | None, client: str, session: str) -> None:
    if state is None or not session:
        return
    directory = _session_dir(state, client, session)
    try:
        for child in directory.iterdir():
            child.unlink(missing_ok=True)
        directory.rmdir()
    except OSError:
        return


def _journal(state: Path | None, fields: dict) -> None:
    if state is None:
        return
    try:
        path = state / "hook.log"
        if path.exists() and path.stat().st_size >= JOURNAL_MAX_BYTES:
            path.replace(path.with_suffix(".log.1"))
        line = json.dumps({"t": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                           **fields}, ensure_ascii=False)
        with path.open("a", encoding="utf-8") as handle:
            handle.write(line + "\n")
    except OSError:
        return


def _payload(raw: str) -> dict:
    try:
        value = json.loads(raw)
    except (TypeError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def _tool_input(value) -> dict:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except ValueError:
            return {}
        return parsed if isinstance(parsed, dict) else {}
    return {}


def _file_paths(tool_input) -> list[str]:
    data = _tool_input(tool_input)
    out = []
    for key in ("file_path", "path", "output_path"):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            out.append(value.strip())
    return out


def _patch_paths(tool_input) -> list[str]:
    data = _tool_input(tool_input)
    text = data.get("command") if isinstance(data.get("command"), str) else ""
    if not text and isinstance(tool_input, str):
        text = tool_input
    out = []
    for match in PATCH_PATH_RE.findall(text):
        value = match.strip()
        if value and value not in out:
            out.append(value)
    return out


def _rel_path(root: Path, raw: str, cwd: str) -> str | None:
    value = (raw or "").strip()
    if not value:
        return None
    if value.startswith(("a/", "b/")) and value[2:]:
        value = value[2:]
    if not os.path.isabs(value):
        candidates = [root / value]
        if cwd:
            candidates.append(Path(cwd) / value)
        for candidate in candidates:
            if candidate.exists():
                value = str(candidate)
                break
        else:
            value = str(candidates[0])
    try:
        rel = os.path.relpath(os.path.abspath(value), str(root))
    except ValueError:
        return None
    if rel == ".." or rel.startswith(".." + os.sep) or os.path.isabs(rel):
        return None
    return rel.replace(os.sep, "/")


def _as_list(value) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value]
    if value:
        return [str(value)]
    return []


def _doc_title(doc: dict) -> str:
    match = re.search(r"(?m)^# (.+?)\r?$", doc.get("text", ""))
    return match.group(1).strip() if match else doc["rel"]


def _docs_for(inputs: list[str]) -> list[tuple[str, str]]:
    found: dict[str, str] = {}
    domains = router.load_domains()
    for path in inputs:
        for doc in domains:
            patterns = _as_list(doc["meta"].get("paths"))
            if router.match_path(path, patterns):
                found[doc["rel"]] = _doc_title(doc)
    return sorted(found.items())


def _more_command(inputs: list[str]) -> str:
    plain = inputs and all(PLAIN_PATH_RE.match(item) for item in inputs)
    if not plain or sum(len(item) + 1 for item in inputs) > 200:
        return "`python3 scripts/knowledge_router.py --path <edited files>`"
    if len(inputs) == 1:
        return f"`python3 scripts/knowledge_router.py --path {inputs[0]}`"
    return "`python3 scripts/knowledge_router.py --paths " + " ".join(inputs) + "`"


def _render(header: str, docs: list[tuple[str, str]], inputs: list[str]) -> str:
    lines = [header] + [f"- {path} - {title}" for path, title in docs]
    text = "\n".join(lines)
    if len(text) <= TEXT_LIMIT:
        return text
    more = _more_command(inputs)
    kept = [header]
    shown = 0
    while shown < len(docs):
        tail = f"and {len(docs) - shown - 1} more - run {more}"
        candidate = "\n".join(kept + [f"- {docs[shown][0]} - {docs[shown][1]}", tail])
        if len(candidate) > TEXT_LIMIT:
            break
        kept.append(f"- {docs[shown][0]} - {docs[shown][1]}")
        shown += 1
    return "\n".join(kept + [f"and {len(docs) - shown} more - run {more}"])


def _context_json(client: str, event: str, text: str) -> str:
    if client == "codex":
        value = {"hookSpecificOutput": {
            "hookEventName": event,
            "additionalContext": text,
        }}
    else:
        value = {"context": text}
    try:
        return json.dumps(value, ensure_ascii=False)
    except ValueError:
        return ""


def _deny_once(state: Path | None, client: str, session: str, agent: str,
               root: Path, inputs: list[str], now: float) -> tuple[int, str, str]:
    docs = _docs_for(inputs)
    shown = _shown(state, client, session, agent) if session else set()
    docs = [(path, title) for path, title in docs if _hash(path) not in shown]
    if not docs:
        return 0, "", ""
    text = _render(DENY_HEADER, docs, inputs)
    keys = [path for path, _ in docs]
    if not session:
        return 0, _context_json(client, "PreToolUse", _render(CONTEXT_HEADER, docs, inputs)), ""
    if _mark(state, client, session, agent, keys, now):
        return DENY_EXIT, "", text
    return 0, _context_json(client, "PreToolUse", _render(CONTEXT_HEADER, docs, inputs)), ""


def _hint(state: Path | None, client: str, session: str, agent: str,
          root: Path, inputs: list[str], now: float) -> tuple[int, str, str]:
    docs = _docs_for(inputs)
    shown = _shown(state, client, session, agent) if session else set()
    docs = [(path, title) for path, title in docs if _hash(path) not in shown]
    if not docs:
        return 0, "", ""
    _mark(state, client, session, agent, [path for path, _ in docs], now)
    return 0, _context_json(client, "PostToolUse", _render(VIEW_HEADER, docs, inputs)), ""


def run_hook(client: str, event: str, raw: str, env: dict | None = None,
             root: Path | None = None, now: float | None = None) -> tuple[int, str, str]:
    env = dict(os.environ if env is None else env)
    root = root or ROOT
    now = time.time() if now is None else now
    state = _state_dir(env)
    journal = {"client": client, "event": event}
    code, out, err = 0, "", ""
    try:
        if env.get(DISABLE_ENV) == "1":
            return 0, "", ""
        data = _payload(raw)
        if not data:
            return 0, "", ""
        session = str(data.get("session_id") or "")
        agent = str(data.get("agent_id") or "")
        cwd = str(data.get("cwd") or "")
        tool = str(data.get("tool_name") or "")
        source = str(data.get("source") or "")
        journal.update({"tool": tool, "session": _hash(session) if session else ""})
        inputs = []
        if client == "crush" and event == "PreToolUse":
            if tool in CRUSH_WRITE_TOOLS:
                inputs = _file_paths(data.get("tool_input"))
                code, out, err = _deny_once(state, client, session, agent, root,
                                            [p for p in (_rel_path(root, v, cwd) for v in inputs) if p], now)
        elif client == "crush" and event == "PostToolUse" and tool == "view":
            inputs = _file_paths(data.get("tool_input"))
            code, out, err = _hint(state, client, session, agent, root,
                                   [p for p in (_rel_path(root, v, cwd) for v in inputs) if p], now)
        elif client == "crush" and event == "PostCompact":
            _reset(state, client, session)
        elif client == "codex" and event == "PreToolUse":
            raw_paths = _patch_paths(data.get("tool_input")) if tool == "apply_patch" \
                else _file_paths(data.get("tool_input"))
            inputs = [p for p in (_rel_path(root, v, cwd) for v in raw_paths) if p]
            code, out, err = _deny_once(state, client, session, agent, root, inputs, now)
        elif client == "codex" and event == "SessionStart" and source in ("compact", "clear"):
            _reset(state, client, session)
        journal["paths"] = len(inputs)
    except Exception:
        code, out, err = 0, "", ""
    journal["code"] = code
    _journal(state, journal)
    return code, out, err


def main() -> int:
    if len(sys.argv) != 3:
        return 0
    try:
        raw = sys.stdin.read()
    except OSError:
        return 0
    code, out, err = run_hook(sys.argv[1], sys.argv[2], raw)
    if out:
        sys.stdout.write(out)
    if err:
        sys.stderr.write(err)
    return code


if __name__ == "__main__":
    sys.exit(main())

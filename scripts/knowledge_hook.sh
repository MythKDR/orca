#!/bin/sh
# Runs knowledge_hook.py and translates its private deny code (10) into the
# client code 2. Any other error, including a Python crash, yields 0: a hook
# failure must never block an edit. Kill switch - ORCA_KB_HOOKS_DISABLE=1.
#
# Usage: scripts/knowledge_hook.sh <crush|codex> <Event>

pass() {
	cat >/dev/null
	exit 0
}

[ "${ORCA_KB_HOOKS_DISABLE:-}" = 1 ] && pass
root=$(cd "$(dirname "$0")/.." 2>/dev/null && pwd) || pass
[ -f "$root/scripts/knowledge_hook.py" ] || pass
command -v python3 >/dev/null 2>&1 || pass

PYTHONDONTWRITEBYTECODE=1 python3 "$root/scripts/knowledge_hook.py" "$@"
code=$?
[ "$code" -eq 10 ] && exit 2
exit 0

#!/usr/bin/env python3
"""Knowledge-layer router for the Orca repository, usable by any AI agent.

It does not depend on Claude/Codex/Crush: it reads the frontmatter of the
domain docs and selects documents by file path or by task text. Examples:

    python3 scripts/knowledge_router.py --query "localization catalog"
    python3 scripts/knowledge_router.py --path src/renderer/src/i18n/i18n.ts
    python3 scripts/knowledge_router.py --paths src/main/pty/pty.ts src/main/git/git.ts
    python3 scripts/knowledge_router.py --list
    python3 scripts/knowledge_router.py --validate

Knowledge layer: docs/knowledge_layer/. Domain docs: docs/knowledge_layer/domains/.
"""

from __future__ import annotations

import argparse
import fnmatch
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs" / "knowledge_layer"
DOMAINS = DOCS / "domains"

REQUIRED_META = ("domain", "title", "when", "paths", "keywords")
REQUIRED_HEADINGS = (
    "## Purpose",
    "## Key decisions",
    "## Gotchas",
    "## Related domains",
)
REQUIRED_FILES = (
    "_index.md",
    "_architecture-overview.md",
    "_gaps.md",
    "_model-adapters.md",
    "CONTRIBUTING.md",
)


def parse_frontmatter(text: str) -> dict:
    """Minimal YAML frontmatter parser for domain docs (stdlib only)."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}
    end = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end = i
            break
    if end is None:
        return {}

    meta: dict = {}
    current_list = None
    for raw in lines[1:end]:
        line = raw.rstrip()
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if line.lstrip().startswith("- ") and current_list:
            value = line.lstrip()[2:].strip().strip('"').strip("'")
            if value:
                meta[current_list].append(value)
            continue
        match = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if not match:
            continue
        key, value = match.group(1), match.group(2).strip()
        if not value:
            current_list = key
            meta[key] = []
        else:
            current_list = None
            meta[key] = value.strip('"').strip("'")
    return meta


def load_domains() -> list[dict]:
    domains = []
    if not DOMAINS.exists():
        return domains
    for path in sorted(DOMAINS.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        meta = parse_frontmatter(text)
        if not meta:
            continue
        domains.append({
            "path": path,
            "rel": str(path.relative_to(ROOT)),
            "meta": meta,
            "text": text,
        })
    return domains


def _as_list(value) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value]
    if value:
        return [str(value)]
    return []


def match_path(path: str, patterns: list[str]) -> int:
    score = 0
    normalized = path.replace("\\", "/").lstrip("./")
    for pattern in patterns:
        pattern = pattern.replace("\\", "/").lstrip("./")
        if any(ch in pattern for ch in "*?["):
            if fnmatch.fnmatch(normalized, pattern):
                score = max(score, len(pattern))
        elif normalized == pattern or normalized.startswith(pattern.rstrip("/") + "/"):
            score = max(score, len(pattern) + 10)
    return score


def query_score(query: str, meta: dict) -> int:
    query_l = query.lower().strip()
    tokens = [t for t in re.split(r"[^0-9a-z]+", query_l) if len(t) >= 2]
    haystack = " ".join(
        [str(meta.get("domain", "")), str(meta.get("title", "")),
         str(meta.get("when", ""))] + _as_list(meta.get("keywords"))
    ).lower()
    score = sum(1 for token in tokens if token in haystack)
    if query_l and query_l in haystack:
        score += 3
    return score


def print_doc(domain: dict, reason: str) -> None:
    meta = domain["meta"]
    print(f"- {domain['rel']}")
    print(f"  {meta.get('title', '')}")
    print(f"  Read when: {meta.get('when', '')}")
    if reason:
        print(f"  Why: {reason}")


def cmd_query(args) -> int:
    scored = sorted(
        ((query_score(args.query, d["meta"]), d) for d in load_domains()),
        key=lambda item: -item[0],
    )
    scored = [item for item in scored if item[0] > 0][:args.limit]
    if not scored:
        print("No exact domain. Start with docs/knowledge_layer/_index.md.")
        return 0
    print(f"Documents for task: {args.query}")
    for score, domain in scored:
        print_doc(domain, f"match {score}")
    return 0


def cmd_path(args) -> int:
    path = args.path.replace("\\", "/").lstrip("./")
    scored = []
    for domain in load_domains():
        score = match_path(path, _as_list(domain["meta"].get("paths")))
        if score:
            scored.append((score, domain))
    scored.sort(key=lambda item: -item[0])
    if not scored:
        print("No domain for this path. Start with docs/knowledge_layer/_index.md.")
        return 0
    print(f"Documents for path {path}:")
    for score, domain in scored[:args.limit]:
        print_doc(domain, f"path match {score}")
    return 0


def cmd_paths(args) -> int:
    scored: dict[str, tuple[int, dict]] = {}
    for raw in args.paths:
        path = raw.replace("\\", "/").lstrip("./")
        for domain in load_domains():
            score = match_path(path, _as_list(domain["meta"].get("paths")))
            if score and (domain["rel"] not in scored or scored[domain["rel"]][0] < score):
                scored[domain["rel"]] = (score, domain)
    if not scored:
        print("No domain for these paths. Start with docs/knowledge_layer/_index.md.")
        return 0
    print("Documents for paths: " + " ".join(args.paths))
    for score, domain in sorted(scored.values(), key=lambda item: -item[0])[:args.limit]:
        print_doc(domain, f"path match {score}")
    return 0


def cmd_list(args) -> int:
    for domain in load_domains():
        meta = domain["meta"]
        print(f"{meta.get('domain', '?'):24} {meta.get('title', '')} -> {domain['rel']}")
    return 0


def cmd_validate(args) -> int:
    errors: list[str] = []
    domains = load_domains()
    seen: set[str] = set()

    for domain in domains:
        meta = domain["meta"]
        rel = domain["rel"]
        for key in REQUIRED_META:
            if not meta.get(key):
                errors.append(f"{rel}: missing field {key}")
        name = str(meta.get("domain", "")).strip()
        if not name:
            continue
        if name in seen:
            errors.append(f"{rel}: duplicate domain={name}")
        seen.add(name)
        line_count = len(domain["text"].splitlines())
        if line_count > 500:
            errors.append(f"{rel}: {line_count} lines, limit 500")
        for heading in REQUIRED_HEADINGS:
            if heading not in domain["text"]:
                errors.append(f"{rel}: missing section {heading}")
        link = ROOT / ".claude" / "rules" / f"{name}.md"
        if not link.exists():
            errors.append(f"missing .claude/rules/{name}.md")
        elif not link.is_symlink():
            errors.append(f".claude/rules/{name}.md must be a symlink")
        elif link.resolve() != domain["path"].resolve():
            errors.append(f".claude/rules/{name}.md does not point at {rel}")

    for name in REQUIRED_FILES:
        if not (DOCS / name).exists():
            errors.append(f"missing docs/knowledge_layer/{name}")

    index = DOCS / "_index.md"
    if index.exists():
        index_text = index.read_text(encoding="utf-8")
        for domain in domains:
            relative_link = f"domains/{domain['path'].name}"
            if domain["rel"] not in index_text and relative_link not in index_text:
                errors.append(f"_index.md does not link {domain['rel']}")

    if not domains:
        errors.append("no domain docs in docs/knowledge_layer/domains/")

    if errors:
        print("Knowledge layer: errors")
        for error in errors:
            print(f" - {error}")
        return 1

    print(f"Knowledge layer: OK ({len(domains)} domains)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Knowledge-layer router for the Orca repository",
        epilog=(
            "Examples: --query 'localization catalog'; "
            "--path src/renderer/src/i18n/i18n.ts; "
            "--paths src/main/pty/pty.ts src/main/git/git.ts; --list; --validate"
        ),
    )
    parser.add_argument("--query", help="select docs by task text")
    parser.add_argument("--path", help="select docs by file path")
    parser.add_argument("--paths", nargs="+", metavar="FILE",
                        help="select docs by several paths")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--list", action="store_true", help="list domains")
    parser.add_argument("--validate", action="store_true",
                        help="validate the knowledge layer layout")

    args = parser.parse_args()
    if args.validate:
        return cmd_validate(args)
    if args.list:
        return cmd_list(args)
    if args.query:
        return cmd_query(args)
    if args.path:
        return cmd_path(args)
    if args.paths:
        return cmd_paths(args)
    parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())

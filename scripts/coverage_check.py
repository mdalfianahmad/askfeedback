#!/usr/bin/env python3
"""
coverage_check.py — the checksum. Joins PRD acceptance-criterion IDs to the tests
that name them, producing a coverage report derived from the repository rather than
from any session's claim about its own work.

Usage:
    python3 scripts/coverage_check.py PRD.md [search_dir ...] [--manual MANUAL-CHECKS.md] [--release]

Defaults to searching ./apps ./packages ./crates ./tests ./e2e if no dirs given.

Criterion IDs are matched as <STORY>-AC<n>, e.g. US-001-AC1.
- COVERED:  the ID appears in at least one code file under the searched dirs.
- MANUAL:   the PRD line carries "[manual]". Never counted as automated coverage
            and never counted as a gap. Its result lives in MANUAL-CHECKS.md.
- RETIRED:  the PRD line carries "(removed)". Not a gap.
- UNCOVERED: everything else with no test. This is the list that matters.
- ORPHANED: an ID referenced in code that the PRD does not contain.

With --release, any MANUAL criterion without a PASS row (with a date) in the
manual-checks file is also a failure.

Exit codes: 0 = pass, 2 = gaps found, 1 = usage/IO error.

Project copy: adapted from the build-session-prep skill's script to add the
[manual] category and the --release check.
"""

import os
import re
import sys

CRIT_RE = re.compile(r"\b([A-Z]{2,}-\d{1,4}-AC\d{1,3})\b")
DEFAULT_DIRS = ["apps", "packages", "crates", "tests", "e2e"]
CODE_EXT = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".rs", ".py"}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", "target", "__pycache__",
             ".wrangler", "coverage", ".turbo", "playwright-report", "test-results"}
MANUAL_ROW_RE = re.compile(
    r"^\|\s*([A-Z]{2,}-\d{1,4}-AC\d{1,3})\s*\|.*\|\s*PASS\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|",
    re.IGNORECASE)


def parse_prd(path):
    """Return ordered list of (id, text, kind) where kind is active|manual|retired."""
    try:
        with open(path, encoding="utf-8") as f:
            lines = f.read().splitlines()
    except OSError as e:
        print(f"could not read PRD: {e}")
        sys.exit(1)

    found, seen = [], set()
    for ln in lines:
        m = CRIT_RE.search(ln)
        if not m:
            continue
        cid = m.group(1)
        if cid in seen:
            continue
        seen.add(cid)
        text = ln.split(cid, 1)[1].lstrip(" —-–:`").strip()
        text = text.rstrip("`").strip() or "(no description)"
        if "(removed)" in ln.lower():
            kind = "retired"
        elif "[manual]" in ln.lower():
            kind = "manual"
        else:
            kind = "active"
        found.append((cid, text[:70], kind))
    return found


def scan_code(dirs):
    """Return {criterion_id: [file:line, ...]} for every ID referenced in code."""
    hits = {}
    for d in dirs:
        if not os.path.isdir(d):
            continue
        for root, subdirs, files in os.walk(d):
            subdirs[:] = [s for s in subdirs if s not in SKIP_DIRS]
            for fn in files:
                if os.path.splitext(fn)[1] not in CODE_EXT:
                    continue
                p = os.path.join(root, fn)
                try:
                    with open(p, encoding="utf-8", errors="ignore") as f:
                        for i, ln in enumerate(f, 1):
                            for m in CRIT_RE.finditer(ln):
                                hits.setdefault(m.group(1), []).append(f"{p}:{i}")
                except OSError:
                    continue
    return hits


def parse_manual(path):
    """Return {criterion_id: date} for rows marked PASS with a date."""
    done = {}
    if not path or not os.path.isfile(path):
        return done
    with open(path, encoding="utf-8") as f:
        for ln in f:
            m = MANUAL_ROW_RE.match(ln.strip())
            if m:
                done[m.group(1)] = m.group(2)
    return done


def main():
    args = sys.argv[1:]
    if not args:
        print("usage: python3 scripts/coverage_check.py PRD.md [dirs ...] "
              "[--manual MANUAL-CHECKS.md] [--release]")
        sys.exit(1)

    release = "--release" in args
    args = [a for a in args if a != "--release"]
    manual_path = "MANUAL-CHECKS.md"
    if "--manual" in args:
        i = args.index("--manual")
        if i + 1 >= len(args):
            print("--manual needs a path")
            sys.exit(1)
        manual_path = args[i + 1]
        del args[i:i + 2]

    prd_path = args[0]
    dirs = args[1:] or [d for d in DEFAULT_DIRS if os.path.isdir(d)]

    criteria = parse_prd(prd_path)
    if not criteria:
        print(f"No criterion IDs found in {prd_path}.")
        sys.exit(1)

    hits = scan_code(dirs)
    manual_done = parse_manual(manual_path)

    active = [(c, t) for c, t, k in criteria if k == "active"]
    manual = [(c, t) for c, t, k in criteria if k == "manual"]
    retired = [(c, t) for c, t, k in criteria if k == "retired"]
    prd_ids = {c for c, _, _ in criteria}

    covered = [(c, t) for c, t in active if c in hits]
    uncovered = [(c, t) for c, t in active if c not in hits]
    orphaned = sorted(set(hits) - prd_ids)
    manual_pending = [(c, t) for c, t in manual if c not in manual_done]

    print(f"== coverage checksum: {prd_path} ==")
    print(f"searched: {', '.join(dirs) if dirs else '(no dirs found)'}")
    print(f"\n{len(covered)}/{len(active)} automated criteria covered"
          f"{f', {len(uncovered)} uncovered' if uncovered else ''}; "
          f"{len(manual) - len(manual_pending)}/{len(manual)} manual checks recorded")

    if uncovered:
        print(f"\n--- UNCOVERED ({len(uncovered)}) — in the PRD, no test names them ---")
        for c, t in uncovered:
            print(f"  {c}  {t}")

    if orphaned:
        print(f"\n--- ORPHANED ({len(orphaned)}) — referenced in code, not in the PRD ---")
        for c in orphaned:
            print(f"  {c}  (first ref: {hits[c][0]})")

    if manual:
        print(f"\n--- MANUAL ({len(manual)}) — never automated coverage; results in {manual_path} ---")
        for c, t in manual:
            state = f"PASS {manual_done[c]}" if c in manual_done else "pending"
            print(f"  {c}  [{state}]  {t}")

    if retired:
        print(f"\n--- RETIRED ({len(retired)}) ---")
        for c, t in retired:
            print(f"  {c}  {t}")

    print()
    failed = bool(uncovered or orphaned or (release and manual_pending))
    if not failed:
        print("PASS — every automated criterion is covered, no orphans"
              + (", every manual check recorded." if release else "."))
        sys.exit(0)
    if release and manual_pending:
        print(f"RELEASE GATE: {len(manual_pending)} manual checks have no PASS row with a date.")
    print("GAPS FOUND — the build is not done, regardless of session reports.")
    sys.exit(2)


if __name__ == "__main__":
    main()

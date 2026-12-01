#!/usr/bin/env python3
"""
prd_slice.py — print only the PRD sections a session needs, so it never loads the
whole file.

Usage:
    python3 scripts/prd_slice.py PRD.md "8.3 Shared contracts" "Area D" US-031

Each selector matches the first heading whose text contains it (case-insensitive)
and prints that heading down to the next heading of the same or higher level.
A story ID (US-031) prints that story alone. A shared-contract ID (SC-9) prints
that contract's paragraph block from section 8.3. Exit code 1 if a selector
matches nothing, so a renamed heading is caught instead of silently printing less.
"""

import re
import sys

HEADING = re.compile(r"^(#{1,6})\s+(.*)$")


SC_RE = re.compile(r"^SC-\d+$")


def contract(lines, selector):
    start = None
    tag = f"**{selector} "
    for i, ln in enumerate(lines):
        if ln.startswith(tag):
            start = i
            break
    if start is None:
        return None
    end = len(lines)
    for j in range(start + 1, len(lines)):
        if lines[j].startswith("**SC-") or HEADING.match(lines[j]):
            end = j
            break
    return lines[start:end]


def slices(lines, selector):
    if SC_RE.match(selector):
        return contract(lines, selector)
    sel = selector.lower()
    for i, ln in enumerate(lines):
        m = HEADING.match(ln)
        if not m or sel not in m.group(2).lower():
            continue
        level = len(m.group(1))
        end = len(lines)
        for j in range(i + 1, len(lines)):
            n = HEADING.match(lines[j])
            if n and len(n.group(1)) <= level:
                end = j
                break
        return lines[i:end]
    return None


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    with open(sys.argv[1], encoding="utf-8") as f:
        lines = f.read().splitlines()
    missing = []
    for sel in sys.argv[2:]:
        out = slices(lines, sel)
        if out is None:
            missing.append(sel)
            continue
        print("\n".join(out).rstrip())
        print()
    if missing:
        print(f"NO MATCH for: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()

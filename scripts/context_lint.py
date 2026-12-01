#!/usr/bin/env python3
"""
context_lint.py — flag context bloat in a CLAUDE.md or PRD.md before a Claude Code
session pays for it on every turn.

Usage:
    python3 context_lint.py <path-to-file>

Output is signal, not a verdict. It measures size and flags likely bloat:
duplicated blocks, aspirational filler, and (for CLAUDE.md) situational rules that
belong in a session brief instead. A human makes the final call.
"""

import sys
import re
from collections import Counter

# Rough token estimate: ~4 chars/token for English prose. Good enough for triage.
CHARS_PER_TOKEN = 4

# Soft thresholds. Not hard limits — just where to start looking.
CLAUDE_TOKEN_SOFT = 1500   # CLAUDE.md is on every turn; keep it tight
PRD_TOKEN_SOFT = 6000      # PRD should be section-readable, not read whole
LINE_SOFT = 400

# Phrases that tend to mark aspirational filler rather than load-bearing rules.
ASPIRATIONAL = [
    "strive", "aim to", "try to", "where possible", "as much as possible",
    "best practice", "high quality", "world-class", "clean code", "if needed",
    "when appropriate", "generally", "ideally", "make sure to always",
]

# Words that suggest a rule is situational (belongs in a brief, not CLAUDE.md).
SITUATIONAL = [
    "this feature", "this story", "this session", "for now", "in this case",
    "the current", "today", "this PR", "this migration",
]

# Hedges that make an acceptance criterion untestable.
VAGUE_CRITERIA = [
    "should be able", "should not have access", "as needed", "properly",
    "correctly", "appropriately", "gracefully", "reasonable", "user-friendly",
    "fast", "secure", "robust", "handle errors", "etc.",
]

# Section headers that keep a PRD section self-contained and checkable.
STRUCTURE_MARKERS = ["**Owns:**", "**Depends on:**", "## Shared contracts",
                     "## Story index"]

# Prose that belongs in a separate CONTEXT.md, not in a per-turn-cached PRD.
RATIONALE_MARKERS = [
    "we considered", "alternatives considered", "rationale", "background",
    "why we chose", "trade-off", "in the past", "historically",
]


def check_prd_specificity(text, lines):
    """PRD-only checks: vague criteria, missing structure, rationale bloat."""
    out = []
    low = text.lower()

    vague = [v for v in VAGUE_CRITERIA if v in low]
    if vague:
        out.append("VAGUE CRITERIA: untestable hedges found — rewrite each to name "
                   "actor, trigger, outcome (e.g. 'a deactivated member's next API "
                   "request returns 403 and writes an access_denied audit row'): "
                   + ", ".join(sorted(set(vague))))

    missing = [m for m in STRUCTURE_MARKERS if m not in text]
    if missing:
        out.append("STRUCTURE: missing " + ", ".join(missing) +
                   " — sections without Owns/Depends on aren't self-contained, so "
                   "'read only the X section' won't be sufficient and the session "
                   "will read the whole file.")

    rationale = [r for r in RATIONALE_MARKERS if r in low]
    if rationale:
        out.append("RATIONALE BLOAT: background/justification prose is paid for on "
                   "every session read — move it to a CONTEXT.md no session reads: "
                   + ", ".join(sorted(set(rationale))))

    # Negative-case coverage: acceptance blocks with no denial/rejection criterion.
    crit = [ln for ln in lines if ln.strip().startswith("- [ ]")]
    if crit:
        negatives = [c for c in crit if any(w in c.lower() for w in
                     ("403", "401", "reject", "deni", "fail", "invalid",
                      "unauthor", "must not", "cannot"))]
        if len(negatives) == 0:
            out.append(f"NEGATIVE CASES: {len(crit)} acceptance criteria, none "
                       "covering a denial/rejection/failure path. Missing negatives "
                       "are where security bugs live.")
    return out


def approx_tokens(text):
    return len(text) // CHARS_PER_TOKEN


def find_duplicate_blocks(lines, min_len=2):
    """Flag runs of >=min_len identical non-trivial lines appearing more than once."""
    norm = [ln.strip() for ln in lines]
    blocks = Counter()
    for size in range(min_len, min_len + 3):
        for i in range(len(norm) - size + 1):
            chunk = tuple(norm[i:i + size])
            if all(len(c) > 20 for c in chunk):  # ignore short/boilerplate lines
                blocks[chunk] += 1
    return [(" / ".join(b)[:90], n) for b, n in blocks.items() if n > 1]


def find_repeated_lines(lines):
    """Flag individual non-trivial lines that repeat anywhere in the file
    (scattered near-duplicates, not just consecutive blocks). CLAUDE.md bloat is
    usually restated rules, not copy-paste runs."""
    norm = [ln.strip().rstrip(".") for ln in lines]
    counts = Counter(ln for ln in norm if len(ln) > 15 and not ln.startswith("#"))
    return [(ln[:90], n) for ln, n in counts.items() if n > 1]


def scan_phrases(text, phrases):
    low = text.lower()
    return [p for p in phrases if p in low]


def whole_file_read_hint(is_claude, tokens):
    if not is_claude and tokens > PRD_TOKEN_SOFT:
        return ("PRD is large — make sure briefs point at named SECTIONS "
                "('read the X section'), never the whole file.")
    return None


def main():
    if len(sys.argv) != 2:
        print("usage: python3 context_lint.py <path-to-file>")
        sys.exit(1)

    path = sys.argv[1]
    try:
        with open(path, "r", encoding="utf-8") as f:
            text = f.read()
    except OSError as e:
        print(f"could not read {path}: {e}")
        sys.exit(1)

    lines = text.splitlines()
    tokens = approx_tokens(text)
    name = path.lower()
    is_claude = "claude" in name.rsplit("/", 1)[-1]
    is_prd = "prd" in name.rsplit("/", 1)[-1]

    soft = CLAUDE_TOKEN_SOFT if is_claude else PRD_TOKEN_SOFT

    print(f"== context lint: {path} ==")
    kind = "CLAUDE.md" if is_claude else ("PRD.md" if is_prd else "file")
    print(f"type: {kind}")
    print(f"size: {len(text):,} chars  ~{tokens:,} tokens  {len(lines):,} lines")
    if is_claude:
        print("note: CLAUDE.md is re-sent on EVERY turn of EVERY session — "
              "highest context multiplier in the project.")
    print()

    flags = []

    if tokens > soft:
        flags.append(f"SIZE: ~{tokens:,} tokens exceeds soft target of {soft:,}. "
                     f"Every token here is paid on every turn that reads this file.")
    if len(lines) > LINE_SOFT:
        flags.append(f"LENGTH: {len(lines)} lines (>{LINE_SOFT}). Consider trimming "
                     f"or splitting.")

    dups = find_duplicate_blocks(lines)
    if dups:
        flags.append("DUPLICATION: repeated blocks (candidates to merge):")
        for txt, n in dups[:5]:
            flags.append(f"    ×{n}: {txt}")

    repeats = find_repeated_lines(lines)
    if repeats:
        flags.append("REPEATED LINES: same rule stated more than once "
                     "(dedupe — each copy is paid on every turn):")
        for txt, n in repeats[:5]:
            flags.append(f"    ×{n}: {txt}")

    asp = scan_phrases(text, ASPIRATIONAL)
    if asp:
        flags.append("ASPIRATIONAL FILLER: phrases that often aren't load-bearing "
                     f"— review each: {', '.join(sorted(set(asp)))}")

    if is_claude:
        sit = scan_phrases(text, SITUATIONAL)
        if sit:
            flags.append("SITUATIONAL RULES IN CLAUDE.md: these read as brief-scoped, "
                         "not universal — move to the session brief so they only cost "
                         f"tokens where needed: {', '.join(sorted(set(sit)))}")

    if is_prd:
        flags.extend(check_prd_specificity(text, lines))

    hint = whole_file_read_hint(is_claude, tokens)
    if hint:
        flags.append(f"SECTIONING: {hint}")

    if not flags:
        print("no flags. Still worth a human eye: is every line load-bearing on "
              "every turn?")
    else:
        for fl in flags:
            print(f"[flag] {fl}")

    print()
    print("Reminder: this is signal, not a verdict. Cut what isn't paying rent; "
          "move situational rules to briefs; point briefs at sections.")


if __name__ == "__main__":
    main()

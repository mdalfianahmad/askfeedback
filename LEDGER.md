# Build ledger

Each session adds its own row in its PR. Do not hand-edit criterion lists; `scripts/coverage_check.py` is the source of truth.

Before S0 (2026-12-01): 0/387 automated criteria covered; 0/22 manual checks recorded.

| Session | Branch | PR | Checksum in the PR | Open items carried |
|---|---|---|---|---|
| S0 | s00-scaffold | (this PR) | 18/387 automated criteria covered, 369 uncovered; 0/22 manual checks recorded | US-092-AC6 (used-by half) |
| S1 | s01-display | not opened (gate items 7, 12 failed; owner decides) | 37/387 automated criteria covered, 350 uncovered; 0/22 manual checks recorded | macOS strategy (a) = native Spaces (owner question) |

## Open items

- US-092-AC6 (used-by half): S0 checked structurally only; S3, S5 and S6 must each import the shared schema in their request path and test it.

## Accepted in writing (will not be closed)

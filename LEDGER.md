# Build ledger

Each session adds its own row in its PR. Do not hand-edit criterion lists; `scripts/coverage_check.py` is the source of truth.

Before S0 (2026-12-01): 0/387 automated criteria covered; 0/22 manual checks recorded.

| Session | Branch | PR | Checksum in the PR | Open items carried |
|---|---|---|---|---|
| S0 | s00-scaffold | (this PR) | 18/387 automated criteria covered, 369 uncovered; 0/22 manual checks recorded | US-092-AC6 (used-by half) |
| S1 | s01-display | (this PR) | 37/387 automated criteria covered, 350 uncovered; 0/22 manual checks recorded | US-033-AC1/AC2, US-036-AC2 (real window via owner TV checks) |
| S2 | s02-relay-core | (this PR) | 75/387 automated criteria covered, 312 uncovered; 0/22 manual checks recorded | US-092-AC6 relay half for S3 routes (form PUT, submissions) |
| S3 | s03-relay-sessions | (this PR) | 171/387 automated criteria covered, 216 uncovered (after merging S6); 0/22 manual checks recorded | S4 replaces `scheduleFlush` and `runSheetsCron`; ensure_tab header read through `ensureTabHeader` |
| S6 | s06-desktop-shell | (this PR) | 117/387 automated criteria covered, 270 uncovered; 0/22 manual checks recorded | US-004-AC5/AC6 manual (owner, volunteer) |
| S7 | s07-home-items | (this PR) | 153/387 automated criteria covered, 234 uncovered; 0/22 manual checks recorded | US-077-AC2 Start/Stop (S8/S9), US-078-AC1/AC2 live-feed Google state (S8/S9), US-086-AC2/AC3 builder and live screens (S8/S9) |
| S8 | s08-class-host | (this PR) | 238/387 automated criteria covered, 149 uncovered; 0/22 manual checks recorded | US-077-AC2, US-078-AC1/AC2, US-086-AC2/AC3, US-037-AC3: event builder and event live screens (S9) reuse the S8 components; US-033-AC4 "closes when the app quits" owner check |

## Open items

- US-092-AC6 (used-by half): S0 checked structurally only; S3 and S5 must each import the shared schema in their request path and test it. Desktop half done by S6 (`apps/desktop/src/api/client.test.ts`).
- US-033-AC1/AC2, US-036-AC2: real window behaviour proven only by owner TV checks.
- US-086-AC4, US-087-AC4: real window restore/focus proven only by unit-tested rules; owner checks in QA pass.
- US-086-AC2/AC3: layout/no-scroll tests cover Connect, Home, Settings only; S8 adds class live, S9 adds builder and event live to e2e/desktop/layout.spec.ts.

- US-077-AC2 (Start/Stop part), US-078-AC1/AC2 (live-feed Google state), US-086-AC2/AC3 (builder, live): S8 and S9 finish them; S7 shipped `useConnectivity().needsServer`, `reportGoogle` and `ItemHeader` for them.

- S8 closed the class-screen part of US-077-AC2 (Start/Stop), US-078-AC1/AC2, US-086-AC2/AC3 and US-037-AC3. Still S9's (event builder and event live): US-077-AC2 Start/Stop on the event live screen, US-078-AC1/AC2 on the event live feed, US-086-AC2/AC3 builder and event live, US-037-AC3 chip is in `ItemHeader` so S9 gets it by using the header. PARTIAL until S9.

## Accepted in writing (will not be closed)
- US-032-AC1/AC2/AC3: layout shipped in 86da38c before its tests (944027f); tests shown red by mutation; accepted by owner 2026-12-01.

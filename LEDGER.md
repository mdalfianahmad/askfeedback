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
| S4 | s04-relay-google | (this PR) | 215/387 automated criteria covered, 172 uncovered; 0/22 manual checks recorded | BATCH_ROWS lowered to 50 (owner); re-measure CPU on the real Worker; `missing` spreadsheet has no way back yet |
| S5 | s05-phone | (this PR) | 304/387 automated criteria covered, 83 uncovered; 0/22 manual checks recorded | US-064-AC8 manual (owner QA on the oldest iPhone and Android) |
| S8 | s08-class-host | (this PR) | 238/387 automated criteria covered, 149 uncovered; 0/22 manual checks recorded | US-077-AC2, US-078-AC1/AC2, US-086-AC2/AC3, US-037-AC3: event builder and event live screens (S9) reuse the S8 components; US-033-AC4 "closes when the app quits" owner check |
| S9 | s09-event | (this PR) | 374/387 automated criteria covered, 13 uncovered; 0/22 manual checks recorded | US-042-AC2 PARTIAL (drag by mouse) (synthetic DOM events only; `dragDropEnabled` for Windows is the owner's); US-045/046 owner check on two laptops |
| Fix | fix-e2e-relay-crash | (this PR) | 335/387 automated criteria covered, 52 uncovered; 0/22 manual checks recorded | none |
| S10 | s10-release | (this PR) | 387/387 automated criteria covered; 0/22 manual checks recorded | US-080-AC4/AC5, US-081-AC2, US-082-AC7/AC8, US-083-AC2, US-084-AC4, US-093-AC5 manual (owner, volunteer); first Release run unverified (tauri-action `--config`, one draft) |
| Fix | claude/bold-curie-9901hh | (this PR) | 387/387 automated criteria covered; 0/22 manual checks recorded | Test build re-run (owner); `relay-config.test.ts` still expects the placeholder D1 id after cutover (pre-existing, relay not touched) |
| Fix | claude/bold-curie-9901hh (D1 test) | (this PR) | 387/387 automated criteria covered; 0/22 manual checks recorded | none |
| Fix | claude/bold-curie-9901hh (More menu) | (this PR) | 387/387 automated criteria covered; 1/22 manual checks recorded | owner: open More in the next Test build |

## Open items

- US-092-AC6 (used-by half): S0 checked structurally only; S3 and S5 must each import the shared schema in their request path and test it. Desktop half done by S6 (`apps/desktop/src/api/client.test.ts`). Phone half done by S5 (`apps/relay/audience/src/lib/api.ts`, `e2e/audience/us-092-phone-validation.spec.ts`).
- US-033-AC1/AC2, US-036-AC2: real window behaviour proven only by owner TV checks.
- US-086-AC4, US-087-AC4: real window restore/focus proven only by unit-tested rules; owner checks in QA pass.
- US-086-AC2/AC3: layout/no-scroll tests cover Connect, Home, Settings only; S8 adds class live, S9 adds builder and event live to e2e/desktop/layout.spec.ts. CLOSED by S9 (builder and event live in `e2e/desktop/layout.spec.ts`).
- S4 batch size: a 200-row flush measured 19.9–33.1 ms sampled CPU in local `wrangler dev`; owner set `BATCH_ROWS` to 50. Re-measure on the real Worker after cutover.
- S4: `items.spreadsheet_state = 'missing'` (US-071-AC3) has no route back to `ready`; the session that builds reconnect/recreate clears it.

- US-077-AC2 (Start/Stop part), US-078-AC1/AC2 (live-feed Google state), US-086-AC2/AC3 (builder, live): S8 and S9 finish them; S7 shipped `useConnectivity().needsServer`, `reportGoogle` and `ItemHeader` for them. CLOSED by S9 for the event screens (see the next lines).

- S8 closed the class-screen part of US-077-AC2 (Start/Stop), US-078-AC1/AC2, US-086-AC2/AC3 and US-037-AC3. Still S9's (event builder and event live): US-077-AC2 Start/Stop on the event live screen, US-078-AC1/AC2 on the event live feed, US-086-AC2/AC3 builder and event live, US-037-AC3 chip is in `ItemHeader` so S9 gets it by using the header. PARTIAL until S9. CLOSED by S9: US-077-AC2 (event live Start/Stop and builder Start offline), US-078-AC1/AC2 (event live polls), US-086-AC2/AC3 (builder, event live), US-037-AC3 (chip on both event screens).

- S9 PARTIAL: US-042-AC2 (drag by mouse). The handle, the drop rule and the saved order are tested with synthetic DOM drag events (jsdom); no real mouse drag was seen. Move up / Move down are fully tested. Owner: drag a card with a real mouse on the Mac build and on Windows. If Windows does not drag, set `dragDropEnabled: false` on the main window in `apps/desktop/src-tauri/tauri.conf.json` (outside S9's file scope; WebView2 swallows HTML5 drag events while it is on). Whoever owns `tauri.conf.json` finishes it.
- S9: question IDs are minted on the desktop; the relay keeps IDs it already holds and gives every other one a new ID on each save, so a question added in this visit gets a fresh server ID on every autosave until the form is read again (no effect on a sitting: Start snapshots the IDs held at that moment). Whoever next touches `PUT /form` may keep client IDs for new questions.

- S8 `class.spec.ts` US-032-AC2 focus-ring check failed once on chromium in S9's full run — watch for flakiness.

- S10: S9's `dragDropEnabled` item: set to false on the main window in `tauri.conf.json` (config test in `tests/config/release-config.test.ts`). The real-mouse drag check on Mac and Windows stays with the owner (US-042-AC2 PARTIAL).
- S10: S0 item (direct `tauri build` ships localhost in the CSP): CLOSED for releases — `release.yml` writes the overlay and passes `--config src-tauri/gen/tauri.csp.json` (workflow test).
- S10: S6 item (`RELAY_URL` falls back to localhost): PARTIAL — the Release workflow refuses to build without a non-local https `VITE_RELAY_URL` (guard executed in a test); the app-side fallback in `apps/desktop/src/session/Session.tsx` is unchanged (outside S10's file scope) and still applies to Test builds and dev.
- S10: S1 item (`cargo test -p askfeedback-desktop` in ci.yml, needs webkit2gtk on the runner): OPEN — S10 may only change ci.yml's coverage step.
- S10 manual: US-080-AC4/AC5, US-081-AC2, US-082-AC7/AC8, US-083-AC2, US-084-AC4, US-093-AC5. Every OS-screen line in INSTALL.md is marked (unverified) until checked. The first Release run also proves tauri-action takes `--config` from `args` and that the Windows job adds to the macOS draft rather than making a second one.

## Accepted in writing (will not be closed)
- S5 (owner-accepted): the phone screens and the US-064, US-085 and US-092 code landed before their tests; their tests were shown failing by deliberate mutations instead of a prior red run.
- US-032-AC1/AC2/AC3: layout shipped in 86da38c before its tests (944027f); tests shown red by mutation; accepted by owner 2026-12-01.

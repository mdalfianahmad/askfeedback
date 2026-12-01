# Session plan

Who reads this: you, when you run each session. Sessions never read it. Each session's paste-ready prompt is in `prompts/SNN.md`. START-HERE.md is the short version.

All build sessions run as Claude Code cloud sessions at claude.ai/code, in the `askfeedback` environment (SETUP.md part C). Work on your Mac (test builds, the cutover, releases) is done by Claude in the Claude desktop app with Desktop Commander, when you ask.

## 1. The plan

Serial: one session at a time, each starting after the previous one is merged.

| # | Scope | Criteria | Model | Starts after |
|---|---|---|---|---|
| S0 | Scaffold, shared package, test harness, CI, runtime contracts | 18 | Opus | START-HERE steps 1–3 |
| S1 | QR window, second-display fullscreen, Test build workflow | 26 (7 manual) | Opus | S0 |
| S2 | Relay core: schema, workspace key, items | 37 | Opus | S0 |
| S3 | Relay: sessions, public routes, submissions, limits, live feed, form API | 54 | Opus | S2 |
| S4 | Relay: Google drivers, write queue, retries, status, housekeeping | 45 | Opus | S3 |
| S5 | Phone pages, every audience state | 54 (1 manual) | Sonnet | S4 |
| S6 | Desktop shell: routing, API client, Connect, key storage, Settings › Workspace | 43 (2 manual) | Opus | S2 |
| S7 | Desktop: Home, item management, connectivity and Google banners | 37 | Sonnet | S6 |
| S8 | Desktop: class host screen, QR wiring, keep-awake | 35 (4 manual) | Sonnet | S7 and your TV checks after S1 |
| Cutover | Relay onto Cloudflare with real Google (CUTOVER.md) | — | Claude in the desktop app + you | S8 |
| S9 | Desktop: event builder and event live | 39 | Sonnet | S8 |
| S10 | Updates, release pipeline, installers, INSTALL.md | 21 (8 manual) | Opus | S9 and the cutover |
| QA | Your pass through the real app, producing one punch list | — | you | S10 |
| F1–F3 | Fix sessions from the punch list | — | Sonnet; Opus for key auth or the write queue | QA |

All 409 criteria are assigned to exactly one session (checked by script). 22 are `[manual]`: sessions make them possible; you record results in MANUAL-CHECKS.md.

Why these models: Opus for the foundation, the display spike, every relay session (auth, concurrency, idempotency, the queue), desktop key handling and the release pipeline, because a missed rule there is expensive and hard to spot. Sonnet for screens built against finished designs and a finished API. Set the model with `/model opus` or `/model sonnet` as the first message; never switch inside a session.

## 2. Coherence check of the split

1. **Unassigned jobs.** Every job has an owner: the cron handler (S3 creates it; S4 adds retries, probe, purge, keep-alive); `npm run db:reset:local` and the local seed (S2); static-asset routing for phone pages (S0); the desktop API client and poller (S6); `/api/status` (S2 creates, S4 completes the Google fields); the Test build workflow (S1); the Release workflow (S10).
2. **CLAUDE.md against briefs.** "No key in tests" would have blocked every auth test; CLAUDE.md names the PRD fixture key as test data. CLAUDE.md now also says sessions run on Linux with no screen, matching the prompts, which no longer ask any session to run the app.
3. **Handoffs.** Section 3.
4. **Environment parity.** Every SC-11 name is in `.dev.vars.example` (S0), the Vitest pool config (S0, S2) and CUTOVER.md. Cloud sessions use Node 22, as CI does. Release secrets are already in GitHub; `VITE_RELAY_URL` is set at the cutover, before S10.
5. **Shared numbers.** Counts are computed only by the relay; meta strings and plural labels only in `packages/shared`.
6. **Ordering.** No session depends on a later one. S8 waits for your TV checks so it is not built on a fullscreen method that fails on your Mac. The cutover waits for S8 because it needs the Connect and class screens; S10 waits for the cutover because releases need the real relay address.

## 3. What each session hands to the next

| From | To | Handoff |
|---|---|---|
| S0 | all | `packages/shared`, fixtures, npm scripts, Playwright configs, API scan, `ci.yml` |
| S1 | S8, you | display commands and event, `QrCode`, QR views, `src/native/display.ts`, diagnostics screen, `test-build.yml` |
| S2 | S3, S4, S6 | migration `0001_init.sql`; `requireKey`; `rateLimit`; `Clock`; ID generator; error helper; CORS; config guard; route table; test helpers |
| S3 | S4 | pending submissions with fixed `row_number`; `sheet_jobs`; `scheduleFlush` stub; `scheduled()` handler |
| S3, S4 | S5 | public routes and their error codes |
| S6 | S7–S10 | router with placeholder screens; `api` client; global 401 handler; `usePoller`; `src/native/*`; Settings with empty Status and App sections |
| S7 | S8, S9 | `ItemHeader` with the More menu; `Banner` |
| S8 | S9 | `StartStopButton`, `ShowQrButton`, `OpenSpreadsheetButton`, `StoppedBanner`, fullscreen exit chip, open-session store |

## 4. Running one session

1. Open https://claude.ai/code. Start a new session: repository `askfeedback`, environment `askfeedback`.
2. First message: `/model opus` or `/model sonnet`, as the prompt file says.
3. Open the prompt file on GitHub (for example https://github.com/mdalfianahmad/askfeedback/blob/main/prompts/S1.md). Copy everything between the `~~~text` and `~~~` lines. Paste it as the second message.
4. It reads, then shows a plan and waits. If the plan matches the prompt, reply `OK`. If not, say what is wrong in one message.
5. Let it work. You can close the browser; it keeps running. The Claude app on your phone shows its progress.
6. Read its last line: `VERDICT: n/n. Session complete. PR opened: …` or `NOT DONE`.
7. Spot-check one item yourself, for example item 15 ("Criteria in scope NOT closed").
8. Ask: "Is the gate report complete and is the PR open?" (cheap insurance against a silently stalled session).
9. If it says it could not open the PR, use the session's **Create PR** button.

If the verdict is NOT DONE, do not keep chatting in that session. Go to section 7.

## 5. Review each PR in a fresh session

After every session that opened a PR, start a new cloud session in the same environment, send `/model opus`, then paste:

~~~text
Review the open pull request for branch <branch name> against the PRD. You did not write this code. Do not change any file. Do not merge.

1. Read CLAUDE.md, TESTING.md sections 1–3, the session prompt in prompts/<SNN>.md, and only the PRD sections that prompt names (use scripts/prd_slice.py).
2. Read the full diff: `git fetch origin <branch name> main` then `git diff origin/main...origin/<branch name>`.
3. For each criterion the PR claims to close, check from the diff that it is implemented and that its test asserts what the criterion says. A green test that asserts something else is a blocking finding.
4. Check out the branch, run `python3 scripts/coverage_check.py PRD.md`, and compare with the PR's manifest. Any difference is blocking.
5. Check the criteria the PR says it did not close: genuinely blocked, or silently dropped?
6. Check `git log --oneline origin/main..origin/<branch name>`: every story's test(...) commit comes before its feat(...) commit.
7. Check the non-negotiables in the session prompt one by one against the diff.
8. Look for work that no criterion asked for, and for any claim that the app was seen running (sessions cannot run it).
9. Check that the PR's checks on GitHub are green.

Report: BLOCKING findings, NON-BLOCKING findings, and a one-line verdict (merge / fix first).
~~~

## 6. Landing a session

1. The review says merge and the PR's checks are green.
2. On GitHub, open the PR, press **Merge pull request**, then **Confirm merge**.
3. Do the "After it merges" line at the top of the prompt file, if any.

That is all. The session already added its LEDGER.md row in the PR. Local databases do not exist in this setup: each cloud session rebuilds its own.

## 7. When a session fails its gate

1. Leave that session. Do not repair it in the same conversation; that re-sends its whole history on every message.
2. Decide, for each failed item: accept, fix, or spec defect (the PRD is wrong). If unsure, ask Claude in the desktop app to explain the failed items in plain words.
3. Start a fresh cloud session with the same model and paste:

~~~text
FOLLOW-UP to session <SNN> on branch <branch>. CLAUDE.md is loaded.

DO NOT RELITIGATE (decided by the owner):
- <item>: accepted as is / spec defect, PRD amended to: <text> / must be fixed
- ...

SCOPE: exactly these, nothing else:
- <criterion ID>: <what is missing, one line>
- ...

Preflight: `git fetch origin <branch> && git switch <branch>`. Read only: prompts/<SNN>.md (NON-NEGOTIABLES and FILE SCOPE), and the PRD lines for the criteria above (scripts/prd_slice.py <story IDs>).
Strict TDD as before. Then run the full COMPLETION GATE from prompts/<SNN>.md for the criteria above only, push to the same branch so the existing PR updates. Do not merge.
~~~

A criterion that cannot honestly be closed stays open. Write it under "Accepted in writing" in LEDGER.md rather than letting a session close it with a proxy test.

## 8. TV checks after S1

You need: your Mac, an HDMI TV or projector and its cable, and S1 merged.

1. In the Claude desktop app, ask: "Run the Ask & Feedback Test build on GitHub and install it on my Mac." (Claude follows CUTOVER.md steps 1 and 11. The build takes about 25 minutes.)
2. Open **Ask & Feedback** from Applications. Open the diagnostics screen (S1's NOTES.md entry says how; Claude can tell you).
3. Plug in the TV. In System Settings, search for "Spaces" and note whether "Displays have separate Spaces" is on.
4. Open the class QR window, press Fullscreen. Note which screen was filled and the `fullscreen strategy=…` line shown on the diagnostics screen.
5. Repeat with "Displays have separate Spaces" switched the other way (macOS asks you to log out for it to apply).
6. Set the TV to a different scale (System Settings › Displays) and repeat once.
7. Turn on mirroring and repeat once.
8. While fullscreen, pull the HDMI cable. The QR window should come back within 4 seconds.
9. Close the QR window while fullscreen; the menu bar and Dock must come back.
10. Tell Claude in the desktop app what you saw at each step; ask it to add the rows to MANUAL-CHECKS.md and open a PR. If no method filled the TV, stop; ask Claude to write a follow-up brief for S1 from your notes. S8 waits.

Windows rows (US-035-AC8, US-038-AC4) stay pending until a Windows PC is available.

## 9. QA pass and punch list (after S10)

1. Ask Claude in the desktop app to run the Test build and install it. Connect to the real relay.
2. Walk every screen (the boards in `design/boards/` and the gap screens in PRD section 5) on the real app, plus the phone pages on the oldest iPhone and Android you can borrow. Use a small window (about 1024×640) and full screen.
3. Fault drills: phone in flight mode on Send; Wi-Fi off on the laptop during a session; lid closed for 5 minutes during a session.
4. Write ONE punch list in a note: each line = screen or story, what you saw, what you expected.
5. In a fresh cloud session with `/model opus`, paste the list with: "Group this punch list into at most three fix sessions by screen and shared component. For each, write a prompt in the format of prompts/S8.md with criterion IDs where they exist. Commit them as prompts/F1.md to F3.md and open a PR. Do not write app code." Merge it, then run F1–F3 like any other session.
6. Fix a defect that repeats across screens at the shared component, once.

## 10. Releasing

Sessions never release. You start releases from GitHub, or ask Claude in the desktop app.

1. The version lives in `apps/desktop/package.json`. To change it, ask Claude in the desktop app: "Bump Ask & Feedback to version 0.1.0 in a PR." Merge the PR.
2. GitHub › your repo › **Actions** › **Release** › **Run workflow** › **Run workflow**. (Or ask Claude: "Run the Ask & Feedback Release workflow.") It takes about 25 minutes and creates the tag `v0.1.0` and a draft release.
3. GitHub › **Releases** › the draft: check it holds the `.dmg`, the `-setup.exe`, the `.app.tar.gz`, the `.sig` files and `latest.json` (US-093-AC5). Press **Publish release**.
4. Before the first release is shared with anyone, ask Claude: "Run `python3 scripts/coverage_check.py PRD.md --release` on a fresh clone of Ask & Feedback." It lists every manual check still missing.

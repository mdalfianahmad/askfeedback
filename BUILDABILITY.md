# Buildability review of PRD v0.1

Read-only review, done before any session prompt. Method: the nine questions from the build-session-prep skill, walking the PRD as a dependency graph. Every defect below has been applied to PRD.md, which is now v0.2. Text was amended in place and new criteria appended; no ID was renumbered.

Who reads this: you, once. Sessions never read it.

## Q1 · Is every screen buildable under the access rules?

Defects found:

- **D1. Phone form shape unspecified.** B11 and B12 need the form title, description and each question's ID, text, type, required flag and options. SC-9 said only `form?`. Blocks US-056, US-058, US-061.
  - Amendment (SC-9, after the table): "Public `form` is `{title, description, questions:[{id, text, type, required, options}]}` taken from the open sitting's snapshot when open, else from the current form."
- **D2. Live response lacks the stop reason.** US-024-AC4 shows a different banner for auto-stop, but the live response carried no reason. Blocks US-024-AC4, US-029-AC2.
  - Amendment (SC-9): "`live.sitting` is `{id, startedAt, stoppedAt, stopReason, tabTitle}` or null when never run."
- **D3. Spreadsheet state and archived count not in the item list.** US-031-AC2 needs to know a spreadsheet is missing; US-016-AC3 needs "Show archived (n)" without a second request.
  - Amendment: US-012-AC1 now lists `spreadsheetState` ("pending" | "ready" | "missing"); SC-9 adds `archivedCount` to the list response.
- **D4. Desktop calls the relay cross-origin.** The Tauri webview's origin is `tauri://localhost` (macOS) or `http://tauri.localhost` (Windows), so every host call is a cross-origin request with an Authorization header. No rule covered CORS, so the first desktop session would have hit a wall or opened CORS to everyone.
  - Amendment (SC-9): CORS rule with an exact origin allowlist. New criterion `US-005-AC5`.

## Q2 · Does every table a story writes have a story that creates it?

- **D5. `fake_sheets` written by US-073 but created by no story.** Also SC-15 said "columns named in the stories", which would make S2 guess column names for S3 and S4.
  - Amendment: SC-15 now lists every table and column, including `fake_sheets`. US-091-AC1 refers to it.
- **D6. Live cursor had no column.** US-027 pages by `seq`, but `submissions` had a text primary key and no ordered sequence.
  - Amendment: `submissions.seq INTEGER PRIMARY KEY AUTOINCREMENT`, `submission_id` UNIQUE (SC-15, US-091-AC1 text).

## Q3 · Can every criterion be observed from a coding session?

- **D7. Release-workflow facts.** US-080-AC1 asserted what a tag-triggered macOS runner does, and US-093-AC4 asserted a drafted release. No session pushes tags.
  - Amendment: US-080-AC1 now checks the workflow file and a local Mac build. New `US-093-AC5` [manual]: the owner pushes a test tag and confirms the draft release.
- **D8. Cron day-of-week numbering.** "Sunday" as `0` is ambiguous across cron dialects.
  - Amendment: US-090-AC1 uses the expression `5 19 * * SUN`; the S4 session confirms the dialect against Cloudflare's docs before relying on it.

Browser-dependent criteria (focus, layout, contrast) are observable: the harness includes Playwright for the desktop UI and phone pages (TESTING.md). Real-device criteria are marked `[manual]`.

## Q4 · Do general rules contradict specific ones?

- **D9. Key creation and rotation.** SC-9 said the relay returns the key; US-001 and US-008 have the desktop generate it so a lost response cannot strand the laptop. The stories are right (a server-generated key whose response is lost is gone for good).
  - Amendment: SC-9 rows now read `POST /api/workspace {key}` → 201 (200 on an identical retry) and `POST /api/workspace/rotate {newKey}` → 200.
- **D10. POST /api/workspace is a key oracle.** 409 versus 200 tells a caller whether a guessed key is the workspace key, bypassing US-006.
  - Amendment: new `US-011-AC4`: a 409 counts as a failed key attempt; the 11th within the window returns 429.
- **D11. Dev surface vs "every route needs a key".** US-005-AC1 enumerates every route and expects 401, but `/__dev/*` is deliberately unauthenticated and gated by environment (US-073-AC4).
  - Amendment: US-005-AC1 excludes `/__dev/*`.
- **D12. Error codes and states used but not listed.** FORM_INVALID, ITEM_ARCHIVED and the Google states appear in stories, not in SC-9.
  - Amendment: SC-9 lists them.

## Q5 · Which rules use the record's time and which use now?

There is one role, so no permission depends on a changing assignment. Time rules:

| Rule | Clock |
|---|---|
| Tab title | sitting `started_at`, in SGT |
| Row Date and Time | submission `received_at`, in SGT |
| Auto-stop | now ≥ `started_at` + 12 h |
| Purge | now ≥ sitting `stopped_at` + 30 days |
| Home "Last run" | latest sitting `started_at` |
| Rate windows | request time |
| Host "Last updated" | the laptop's clock at the last successful poll, shown in SGT |

- **D13. Rate windows were ambiguous** (fixed calendar minute or from the first counted request). Tests written against one fail against the other.
  - Amendment (SC-13): "Each window starts at the first counted request for that key and lasts the stated period; the next request after it ends starts a new window."
- **D14. "Last updated" clock unstated.** Amended in US-077-AC1.

## Q6 · Which writes must be transactional, and what does that imply for scope?

- **D15. A repeated `submissionId` could consume a row number.** With insert-or-ignore followed by a counter update, a retry would bump `next_row` and leave a blank row in the sheet.
  - Amendment: new `US-067-AC4`: a repeated `submissionId` allocates no row number and changes no count.
- **D16. Start and Create each write two rows that must land together** (sitting + `ensure_tab` job; item + `create_spreadsheet` job).
  - Amendment: new `US-020-AC6` and `US-013-AC9`.

Migration scope: all tables and columns are in `0001_init.sql` (S2). S3 and S4 may add new migration files only if a column is genuinely missing, and must say so in their gate.

## Q7 · Who scaffolds the application?

No PRD defect. The plan names S0 as owner of the monorepo, the Tauri shell, the Worker, the audience app shell, the shared package, the harness and CI (SESSIONS.md).

## Q8 · Who owns navigation and shared registries?

No PRD defect; plan-level ownership recorded in SESSIONS.md:

- Desktop router: S6 creates every route (Connect, Home, Settings, class screen, builder, event live) with placeholders that S7, S8 and S9 fill.
- Relay router table: S2 creates it; S3 and S4 add routes. The US-005-AC1 test guards it.
- Tauri capabilities file: S0 creates it; S1, S6, S8 and S10 add permissions.
- Audience router: S5.

## Q9 · Is every count defined once?

Owners: `submissionsCount`, `live.count`, `questionCount`, `pendingWrites` are computed by the relay only; the desktop and phone display them. Meta strings come from `itemMeta` in `packages/shared`.

- **D17. Plural labels on the live screens** ("questions this sitting", "respondents so far") had no owner and would be written twice.
  - Amendment: new `US-092-AC8` puts them in `packages/shared`.

## Also fixed

- **D18.** The story index lacked US-092 and US-093.
- **D19.** Found in the final cross-check: the desktop Playwright suite runs the production build on Vite preview (`http://localhost:4173`), which the CORS allowlist did not include, so every browser-mode desktop test would have been blocked. Amendment (SC-9): the development allowlist now includes `http://localhost:4173`.

## Risk, not a defect

- The Workers Free plan allows 10 ms of CPU per request and per cron run. Building a 200-row write payload and hashing are cheap, but this is unmeasured. S4 measures CPU time of a 200-row flush with `wrangler dev` and records it in NOTES.md; if it exceeds 5 ms, lower the batch size.

## Result

19 defects, all amended. The PRD is buildable at v0.2.

## Addendum · v0.3, moving the build to Claude Code cloud sessions (1 Dec 2026)

Build sessions now run in cloud sessions on Linux with no screen. Re-running Q3 ("can every criterion be observed from a coding session?") against that found:

- **D20. Criteria that assumed a session could run or build the Mac app.** US-080-AC1 asked for a local `npm run tauri build` and `codesign` check; US-093-AC5 had the owner push a tag from a terminal. Amendments: US-080-AC1 now checks the workflow files; new `US-080-AC5` [manual] has the owner run the Test build once; US-093-AC4/AC5 now use a manually started Release workflow that creates the tag; new `US-093-AC6` defines the Test build workflow (assigned to S1) that the owner's display, Keychain and install checks use. Prompts no longer ask any session to run the app.
- **D21. Owner checks that need a live relay were timed before one exists.** US-004-AC5 (Keychain entry) was "during S6", but no relay is deployed until the cutover. Amendment: checked after the cutover. The cutover itself moved from "after S4" to "after S8", because its last steps need the Connect and class screens.

21 defects in total, all amended.

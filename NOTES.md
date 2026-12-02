# Session handoff notes

Each session reads the last entry when it starts and appends one entry when it ends. Name environment variables, never their values. No keys, tokens or passwords.

Entry format:

```
## SNN · <scope> · <YYYY-MM-DD>
- Shipped: <story IDs>
- Not closed: <criterion IDs and why> (or "none")
- Checksum: <summary line of scripts/coverage_check.py>
- Decisions made inside the brief's limits: <one line each>
- New setup the owner must do: <for SETUP.md / CUTOVER.md> (or "none")
- Migrations written, not applied: <file names> (or "none")
- Owner checks now possible: <[manual] criterion IDs> (or "none")
- Watch out: <traps for the next session>
```

## S-prep · Planning package · 2026-12-01
- Shipped: PRD v0.3, BUILDABILITY.md, CLAUDE.md, TESTING.md, SESSIONS.md, SETUP.md, CUTOVER.md, START-HERE.md, MANUAL-CHECKS.md, prompts S0–S10, scripts.
- Not closed: none.
- Checksum: 0/387 automated criteria covered; 0/22 manual checks recorded.
- Decisions: Cloudflare Workers + D1 relay; OAuth (`drive.file`) on the NGO Gmail account; polling; no domain for now; build against the fake Google driver; build sessions run in Claude Code cloud sessions (Ubuntu, Node 22); desktop apps for owner checks come from the Test build workflow.
- New setup the owner must do: START-HERE.md steps 1–3 before S0.
- Already set up: repo `mdalfianahmad/askfeedback`; GitHub secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; public key `keys/updater.pub`.
- Migrations written, not applied: none.
- Owner checks now possible: none.
- Watch out: no Windows machine yet, so every Windows `[manual]` check is pending. Sessions cannot run the desktop app; never claim a screen behaviour was seen.

## S00 · Scaffold, shared package, test harness, CI, runtime contracts · 2026-12-01
- Shipped: US-092 (AC1–AC8), US-093 (AC1–AC3), US-084 (AC1–AC3), US-085 (AC1–AC3), US-076 (AC3).
- Not closed: US-092-AC6 "used by relay, phone and desktop" (accepted by the owner as partial, carried in LEDGER.md Open items) is only enforced structurally (apps depend on `@askfeedback/shared` and may not import `zod`); no route or form exists yet to call the schemas. S2 (relay routes) and the phone/desktop form sessions must parse bodies with `requestBodySchemas` and add tests that show it.
- Checksum: 18/387 automated criteria covered, 369 uncovered; 0/22 manual checks recorded.
- Decisions made inside the brief's limits:
  - Root `overrides: { "vitest": "4.1.12" }`: Vite 8's optional `@vitejs/devtools` peer pulls `vitest@*` (5.x) and crashes npm's arborist (`edgesOut`). The nested `apps/relay/audience` workspace was not the cause.
  - Pins: vitest 4.1.12 (pool-workers needs ^4.1), TypeScript 5.9.3 (typescript-eslint needs <6.1), wrangler 4.124.0 (the version pool-workers 0.23 ships), Playwright 1.63.0 (matches the browsers pre-installed in cloud sessions), Tauri 2.13 (crate and `@tauri-apps/api`).
  - `compatibility_date` is 2026-08-01: the workerd bundled with these packages supports up to 2026-08-22.
  - The audience build writes straight into `apps/relay/dist/public` (the Worker's assets directory).
  - CSP source of truth is `apps/desktop/src-tauri/tauri.conf.json`; `apps/desktop/csp.mjs` swaps the relay origin in `connect-src` for `VITE_RELAY_URL`. Vite preview sends it as a header; `npm run tauri:build` writes `src-tauri/gen/tauri.csp.json` and passes it with `--config`.
  - CI Rust job runs `cargo test -p display-logic` only (PRD 8.9); `npm run test:rust` runs the whole Cargo workspace including `src-tauri`.
  - Fixtures copy the boards as drawn: B1 says "Annual Community Dinner" has 6 feedback questions, B5 shows five questions.
- New setup the owner must do: before the first deploy, replace the D1 `database_id` placeholder and `PUBLIC_BASE_URL` in `apps/relay/wrangler.jsonc`; set secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `RATE_SALT` with Wrangler; release builds need `VITE_RELAY_URL`.
- Migrations written, not applied: none.
- Owner checks now possible: none (no installable build yet).
- Watch out:
  - Run workspace scripts by package name (`--workspace @askfeedback/relay`); a path (`--workspace apps/relay`) also selects the nested audience workspace.
  - `@cloudflare/vitest-pool-workers` is deprecated in favour of `@cloudflare/vitest-plugin`.
  - The desktop Playwright suite does not start a local relay yet; add it as a second `webServer` when a screen first calls the relay.
  - Type packages `@types/react`, `@types/react-dom`, `@types/node` were added without being named in the brief (needed for TypeScript strict).
  - Never put a criterion ID of another session in a comment: the checksum counts it as covered.

## S01 · QR window and fullscreen on the extended display (platform spike) · 2026-12-01
- Shipped: US-033 (AC1–AC3), US-034 (AC1–AC2), US-035 (AC1–AC5), US-036 (AC1–AC2), US-037 (AC1–AC4), US-038 (AC1–AC2), US-093 (AC6).
- Not closed: none of the automated criteria in scope. Owner accepted: `apps/desktop/src/main.tsx`, `package-lock.json`, `Cargo.lock` outside file scope; fake-driver and mocked-IPC proxies for real-window behaviour (covered by the manual TV checks).
- Checksum: 37/387 automated criteria covered, 350 uncovered; 0/22 manual checks recorded.
- Decisions made inside the brief's limits:
  - `crates/display-logic` holds monitor choice, strategy order, the read-back check (monitor name and bounds, window position and size, all within 2 physical px), settle polling (8 × 150 ms), the windowed fallback, exit placement and the watcher. The Tauri layer only implements `WindowDriver` and calls it.
  - Strategy (b) moves the window to a quarter point inside the target, waits 150 ms, then `set_simple_fullscreen(true)`. Strategy (c) is decorations off, always on top, position, size.
  - Log lines describe what was read back (monitor name, window size, monitor scale); a call that errored logs `monitor=none size=0x0 scale=0`, `result=mismatch`.
  - The watcher issues exit on the first poll where the target name is missing (worst case one poll, ≤ 2 s); an empty monitor list is treated as a failed poll. Resize re-runs only the strategy that worked.
  - The QR window loads `/qr?kind=&name=&url=` (Tauri falls back to index.html); `main.tsx` routes it. Diagnostics builds load `src/dev/DevRoot.tsx` lazily behind `import.meta.env.VITE_DIAGNOSTICS === '1'`; a config test builds both ways and proves the release bundle has no diagnostics code.
  - Commands added beyond the brief's three: `display_monitors` and `display_log` (read-only, for the diagnostics screen). They exist in every build; the screen that calls them does not.
  - `serde` (derive) added to the desktop crate for command and event payloads; it was already in the lockfile through Tauri.
  - Custom commands are allowed to every window because the app declares no command manifest (that needs `build.rs`, outside the file scope). `capabilities/qr.json` gives `qr-*` windows `core:default`.
- New setup the owner must do: optional repository variable `VITE_RELAY_URL` for the Test build (unset means `http://localhost:8787`). Run the Test build workflow from the Actions tab to get `askfeedback-macos-test` (zip of the ad-hoc signed app and the dmg) and `askfeedback-windows-test`.
- Migrations written, not applied: none.
- Owner checks now possible: US-035-AC6, US-035-AC7, US-036-AC3, US-037-AC5, US-038-AC3 (macOS, Test build). US-035-AC8, US-038-AC4 wait for a Windows machine.
- Watch out:
  - macOS strategy order is (b) then (c); (a) is skipped there because Tauri's `set_fullscreen_on_monitor` is tao `Fullscreen::Borderless`, which calls `toggleFullScreen:` (native fullscreen in its own Space). Owner decision 2026-12-01. On the Mac the diagnostics log shows `strategy=b` or `strategy=c`, never `a`. Windows runs (a) then (c).
  - Playwright element screenshots inject a stylesheet that the app CSP blocks in WebKit; the e2e QR decode rasterises the rendered SVG markup in a blank page instead.
  - Tests that spawn `vite build` must drop vitest's `NODE_ENV=test`, or React's development build is bundled.
  - `QrFullscreenChip` is built and tested but not placed; S8 puts it on the item screens.

## S02 · Relay core: schema, workspace key, items · 2026-12-01
- Shipped: US-001 (AC1), US-002 (AC1), US-005 (AC1, AC2, AC3, AC5), US-006 (AC1–AC4), US-008 (AC1, AC2), US-011 (AC1, AC2, AC4), US-012 (AC1, AC2), US-013 (AC3, AC4, AC5, AC9), US-014 (AC1, AC2), US-015 (AC2, AC3), US-016 (AC2, AC6), US-017 (AC2, AC5), US-088 (AC1, AC3, AC4, AC5), US-091 (AC1–AC4). Relay half of US-092-AC6 for every body route built here.
- Not closed: none of the automated criteria in scope.
- Outside file scope, accepted by the owner: `apps/relay/vitest.config.ts` binds `TEST_MIGRATIONS` (read with `readD1Migrations`) and adds `setupFiles: test/setup/apply-migrations.ts` (US-091-AC2). It also sets development test vars (`ENVIRONMENT`, `GOOGLE_DRIVER`, `PUBLIC_BASE_URL`, `RATE_SALT`); without them the config guard refuses every request under test. `packages/shared` was added to the scope by the owner for the item name rule.
- Checksum: 75/387 automated criteria covered, 312 uncovered; 0/22 manual checks recorded.
- Decisions made inside the brief's limits:
  - A missing `Authorization` header is not a key attempt and is not counted. A malformed header or an unknown key is counted. All three return the same 401 body.
  - The bearer token goes through shared `normaliseKey`, so lowercase or dashed keys in the header are accepted and hashed in normalised form.
  - The lockout is checked before the key, so a correct key from a locked-out address gets 429 (US-006-AC2). `POST /api/workspace` shares the counter: a 409 counts as a failure and a locked-out address gets 429 there too.
  - 429 KEY_RATE_LIMITED carries `error.detail.retryAfter` (whole seconds) and a `Retry-After` header.
  - Rotating to the current key is a 200 no-op (it cannot be told apart from the US-008-AC2 repeat). The losing rotation gets 401 KEY_INVALID and is not counted as a failed attempt.
  - Workspace, verify and rotate success bodies are `{ok: true}`. They never echo a key.
  - `GET /api/items?archived=1` lists archived items only; without it, non-archived only. Both return `archivedCount`.
  - Item names (owner decision): the rule lives in `packages/shared`. `cleanItemName` applies SC-7 and turns newlines into spaces; `ITEM_NAME_MAX = 80`; the `itemName` schema enforces 1–80 code points. The relay takes names from the shared body schemas. `apps/relay/src/names.ts` keeps only the case-insensitive clash key. The desktop name field (US-014-AC3) should use `cleanItemName` and `ITEM_NAME_MAX`.
  - NAME_TAKEN: names are compared in JavaScript (`toLowerCase`, Unicode-aware). Every create and rename also swaps a version token in `kv` (key `items.names_version`) in the same batch, and the write only lands if its swap won. A concurrent name write forces a re-read, so the check cannot race. SQL `lower()` stays as a second guard.
  - Renaming to the identical stored name returns 200 and queues no job.
  - Code generation: 1 try plus 5 retries on a `items.code` UNIQUE failure, then 500 INTERNAL.
  - Test seams: `env.TEST_HOOKS` `{clock, codeGen, batchFault, afterKeyCheck}`. They are honoured only when `ENVIRONMENT=development`, and only as functions (wrangler vars can't hold functions).
  - `/api/status` `google.state` is `fake` whenever `GOOGLE_DRIVER=fake`. Otherwise it is the `google_state` row's state, or `ok` when there is no row. S4 owns that row.
  - Any `ENVIRONMENT` other than `development` is held to the production rules.
  - Migration extras beyond SC-15 columns: REFERENCES on item_id/sitting_id, CHECKs on enumerated columns, `fake_sheets` primary key (spreadsheet_id, sheet_id), lookup indexes.
  - Seed: RT8W3H gets the five B5 questions, so the relay reports `questionCount` 5 where board B1 says 6. Open House 2026 reuses the B5 question texts with its own ids.
- New setup the owner must do: `RATE_SALT` must be set as a production secret, or every request returns 500 MISCONFIGURED. Apply `apps/relay/migrations/0001_init.sql` to the remote D1 once the database exists (from `apps/relay`: `npx wrangler d1 migrations apply askfeedback --remote`, owner only).
- Migrations written, not applied remotely: `apps/relay/migrations/0001_init.sql`.
- Owner checks now possible: none (no manual criteria in scope).
- Watch out:
  - Relay test helpers call `app.fetch` with an env object built per call (not `SELF`), so the clock and hooks can be injected. The client address is `CF-Connecting-IP`.
  - Storage is isolated per test file but shared between tests in one file: reset tables in `beforeEach` (`resetTables`).
  - `GET /api/health` stays keyless (e2e web server readiness) and is exempt in the US-005-AC1 enumeration. Owner-accepted deviation.
  - Known limitation (owner-accepted): the key lockout check and the failure count are separate statements, so a parallel burst from one address can land a few more than 10 wrong keys before the 429s start. Keys are 80-bit, so this does not matter in practice.
  - CORS runs before the config guard. A preflight from an allowed origin gets 204 even while the relay is MISCONFIGURED, and the 500 that follows carries `Access-Control-Allow-Origin`, so the desktop can read it.
  - Seed vs boards: RT8W3H's `questionCount` is 5 (the five B5 questions), but board B1 says 6. S7 reconciles this.
  - Rate counters older than 24 h are not purged yet (SC-13). Whoever builds the cron does it.
  - US-092-AC6 relay half is done for `POST /api/workspace`, `POST /api/workspace/rotate`, `POST /api/items` and `PATCH /api/items/:id`. S3 owes form PUT and submissions.

## S03 · Relay: sessions, public routes, submissions, abuse limits, live feed, form API · 2026-12-01
- Shipped: US-005 (AC4), US-009 (AC3), US-016 (AC4, AC5), US-017 (AC3), US-020 (AC1, AC2, AC3, AC6), US-021 (AC1, AC2, AC3, AC6), US-022 (AC1–AC4), US-023 (AC1, AC2), US-024 (AC1, AC2, AC3), US-025 (AC1, AC2, AC3), US-026 (AC1), US-027 (AC1), US-028 (AC1), US-030 (AC3, AC5), US-040 (AC3), US-043 (AC6), US-044 (AC2), US-045 (AC3, AC7), US-046 (AC1), US-047 (AC1, AC3), US-048 (AC1), US-049 (AC2), US-061 (AC1), US-067 (AC2, AC4), US-074 (AC1–AC5), US-075 (AC1–AC6). US-092-AC6 relay half for form PUT and submissions.
- Not closed: none of the automated criteria in scope.
- Checksum: 129/387 automated criteria covered, 258 uncovered; 0/22 manual checks recorded.
- Routes added: `POST /api/items/:id/session/start|stop`, `PUT /api/items/:id/form`, `GET /api/items/:id/live`, `POST /api/items/:id/questions/:qid/hide` (host table, behind the key); `GET /api/public/items/:code`, `POST /api/public/items/:code/submissions` (no key, no CORS). The Worker default export is the Hono app with `scheduled` attached; `wrangler.jsonc` has the cron `* * * * *`.
- Decisions made inside the brief's limits:
  - No migration. SC-15 gives `sheet_jobs` no payload column, and the US-091-AC1 test pins the columns. So the `ensure_tab` job carries its SC-8 header by reference: its `sitting_id` points at the sitting's question snapshot, frozen at Start. S4 reads it with `ensureTabHeader(db, jobId)` (`apps/relay/src/jobs.ts`); the header itself comes from shared `sheetHeader(kind, questions)`.
  - Start: the tab number is 1 + the item's sittings already on today's SGT date (by `formatDate(started_at)`, auto-stopped ones included). The insert lands only if the item's sitting count is unchanged and the form version is the one snapshotted; a loser of the `sittings_one_open` index gets the winner's sitting. The 200 body is `{sitting:{id,startedAt,stoppedAt,stopReason,tabTitle}}`. Stop returns the same shape (the latest sitting, or `null` when never run). Stop writes `MAX(now, started_at)`, so skewed laptop clocks can never put a stop before its start.
  - FORM_INVALID `detail.rule` values: `text_empty`, `options_missing`, `option_empty`, `options_duplicate`, `too_many_questions`. The rules live in shared `formStartProblem`. Desktop US-021-AC5 should use them.
  - Form PUT accepts drafts (shared `formPutBody` relaxed: text 0–300, options 0–20 of 0–100, duplicates allowed; text-type questions still carry no options). Start applies the strict rules. Question ids sent back that belong to this form are kept; others get new `fq_` ids. The 200 body is `{version}` only, so the desktop must GET the item to learn ids for new questions. The replace batch claims a per-request token in `kv` (key `form.put:<itemId>`) while the version matches and no sitting is open; every later statement runs only under that token, and the batch's last statement deletes the claim, so no kv row outlives a request (review fix). Class items answer 404 on this route.
  - Submissions, in order: code lookup (unknown → counted lookup, 404/429) → size (Content-Length, then real bytes; 413 TOO_LARGE) → JSON (422) → shared `submissionBody` (422; class text and answer length failures carry `{field, rule, limit}`) → kind match (422) → repeated `submissionId` (200, nothing written or counted) → SC-13 limits (429 RATE_LIMITED, `detail.retryAfter` and `Retry-After`) → open sitting (409 SESSION_CLOSED) → event `sittingId` (409 FORM_CHANGED) → shared `checkAnswers` against the sitting snapshot (422, detail `{field:"answers.<id>", rule, limit?}`) → one batch: insert at `next_row` with `ON CONFLICT (submission_id) DO NOTHING`, then advance `next_row`/`submission_count` only if that row is now at `next_row`.
  - Stored payloads: class `{text}`; event `{answers}` with every snapshot question present ('' or []), checkbox values in option order.
  - Rate limits: every counter is read first; only when all are within limits is each one counted (conditional increment), so a refused request changes no counter. Counter keys are `<label>:<sha256>` (`subdev`, `subaddr`, `subitem`, `lookup`, plus S2's `key`); device ids are hashed with the item id. Known codes are never counted as lookups. Residual race: two parallel requests can each pass the read step, and one may then consume quota on another counter before being refused.
  - Live: question `id` is the `submission_id`; `hiddenIds` lists every hidden id in the sitting, whatever `after` is. A malformed `after` is 422. Class `count` = visible questions; event `count` = the sitting's `submission_count`. `lastAt` is the latest receipt (class: visible only). `pendingWrites` = this item's pending submissions + pending jobs. Events return `questions: []` and `hiddenIds: []`.
  - Hide works only on class questions of the same, non-deleted item; anything else is 404. Hiding twice is 200.
  - Cron: stops sittings with `started_at <= now − 12 h` (stopped_at = cron time, reason `auto`); deletes counters with `window_start < now − 24 h`. Google work goes in `runSheetsCron` in `apps/relay/src/cron.ts` (empty).
  - `scheduleFlush(ctx, env, itemId)` in `apps/relay/src/sheets/schedule.ts` is a documented no-op called after every accepted insert. S4 replaces its body.
  - New shared rules: `formStartProblem`, `sheetHeader`, `FORM_MAX_QUESTIONS`, `CHOICE_TYPES` (form.ts); `checkAnswers`, `SHORT_ANSWER_MAX`, `PARAGRAPH_ANSWER_MAX` (answers.ts); `lengthProblem` (text.ts). The phone (S5) should use `checkAnswers` and `lengthProblem` so its messages match the relay.
- Review fixes (PR #7): the US-045-AC7 fault now lands after the items update (index 2), and the snapshot includes `kv`. It was shown red against a statement-by-statement version: `AssertionError: expected [ [ { …(4) }, … ], …(2) ] to deeply equal [ … ]`. The `form.put` claim row is deleted in the same batch; its test failed first with `expected [ Array(1) ] to deeply equal []`.
- Owner-accepted after review (no code change):
  - US-020-AC2: the ensure_tab header is rebuilt by reference from the sitting's question snapshot (`ensureTabHeader`). S4 relies on this.
  - US-023-AC1: the sitting-count check usually settles a start race before the one-open index does; the index remains the final guard.
  - Rate limits are check-then-count, so they are loose under concurrency (see above).
  - Small extras: the `Retry-After` header, the hide response body `{id, hidden}`, 422 on a malformed `after`, the `too_many_questions` rule, and the Start retry cap of 8 rounds.
  - Late test commits (US-023 clock skew, test cleanup) were disclosed in the PR.
  - Event `lastAt` becomes null once the SC-14 purge removes the rows. S4: consider keeping `lastAt` on the sitting when purging.
- Outside file scope: `packages/shared` (form rules, answer checks, the draft-tolerant form schema) under the brief's "only if a shared schema is missing" clause and the owner's rule that text and form rules live in shared. Four existing US-092-AC6 schema assertions were flipped from refused to accepted for drafts (US-043-AC6).
- New setup the owner must do: none. The cron trigger deploys with `wrangler.jsonc`. No new variables or secrets.
- Migrations written, not applied remotely: none.
- Owner checks now possible: none (no manual criteria in scope).
- Watch out:
  - The seeded open sittings (MN4K7Q since 25 Nov, RT8W3H since 20 Nov) are more than 12 hours old, so the first cron run on a freshly seeded local database auto-stops them. e2e suites that need them open must start sittings through the API or avoid running the cron.
  - Local `main` in a fresh clone can be behind `origin/main`; diff against `origin/main`.
  - Known: seed RT8W3H has 5 questions, while board B1 says 6. Left as is.
## S06 · Desktop shell: routing, API client, Connect, key storage, Settings › Workspace · 2026-12-01
- Shipped: US-001 (AC2–AC7), US-002 (AC2–AC6), US-003 (AC1–AC6), US-004 (AC1–AC4), US-007 (AC1–AC4), US-008 (AC3–AC7), US-009 (AC1, AC2), US-010 (AC1, AC2), US-011 (AC3), US-086 (AC1–AC4), US-087 (AC3, AC4). Desktop half of US-092-AC6: `apps/desktop/src/api/client.ts` parses every body with `requestBodySchemas` before sending (tested).
- Not closed: none of the automated criteria in scope. US-004-AC5/AC6 are manual (below).
- Outside file scope (reported, not hidden): `Cargo.lock` (keyring and the three Tauri plugins named by the brief); `packages/shared` (key typing rule `keyFieldInput`, `maskKey`, `redactKeys`, and `z.config({ jitless: true })`); `tests/config/desktop-contract.test.ts` (main capability now also grants `clipboard-manager:allow-write-text`); `tests/config/playwright-config.test.ts` (desktop suite now has two web servers).
- Checksum: 117/387 automated criteria covered, 270 uncovered; 0/22 manual checks recorded.
- Layout of the desktop app:
  - `src/session/Session.tsx` holds the key in memory and the route (in-memory state, never the URL), and owns the one 401 handler: stop all pollers, clear the Home cache, show Connect with the US-009 text, then `key_delete` and `qr_close_all`.
  - `src/api/client.ts`: `createApi`. Calls default to the stored key; a 401 there goes to the handler. Join, create and pending-key verify pass an explicit key (or none), and their 401 stays with the caller. No response (offline, CORS, 8 s timeout) is a `NetworkError` whose message is the US-001-AC7 technical line.
  - `src/api/poller.ts` + `usePoller`: SC-10. One request in flight by construction (next tick is scheduled only after the previous settles), 8 s abort, backoff 2/4/8/15 s, registry for `stopAllPollers()`.
  - `src/session/rotate.ts`: US-008 protocol. At launch, a leftover `workspace-key-pending` is verified: 200 commits it, 401 deletes it, no answer leaves it.
  - `src/session/homeCache.ts`: in-memory cache for S7's Home list; disconnect and 401 clear it.
  - `src/router.ts`: `resolveItemRoute(route, knownIds)` is the US-018-AC4 hook for S7.
  - Rust: `credentials.rs` (service `org.askfeedback.desktop`, accounts `workspace-key`, `workspace-key-pending`; one cached `keyring::Entry` per account), `redact.rs`, `windows.rs` (off-screen rule, second-instance focus, `qr_close_all`).
- Decisions made inside the brief's limits:
  - "Start a new workspace" shows a "Create workspace" button before anything is sent (B0 shows the key directly). Creating on tab click could create the one workspace by accident. The generated key stays in memory for the Connect visit, so a retry resends it (US-001-AC6).
  - Clipboard goes through `invoke('plugin:clipboard-manager|write_text')` in `src/native/clipboard.ts`; no JS plugin package was added.
  - No router library: the route is React state.
  - Settings polls `GET /api/status` on open and every 10 s; Rotate key is enabled only after a successful poll (US-008-AC7). The Status section itself is empty for S7.
  - The version line ("Version x") moved from the old placeholder to the Home placeholder; S7 or S10 decides where it lives.
  - Window state: the plugin tracks only `main` (`with_filter`). It restores in `setup` (`skip_initial_state`), so the off-screen rule runs after the restore. A window counts as on-screen when a point of its title strip is on a monitor.
  - zod runs `jitless`: the webview CSP forbids eval, and zod's eval probe was reported as a CSP violation in Playwright.
- New setup the owner must do: none. No new environment variables. `VITE_RELAY_URL` (existing) sets the relay origin of the desktop build.
- Migrations written, not applied remotely: none.
- Owner checks now possible:
  - US-004-AC5: on the Mac, connect with the key, then open Keychain Access and search `org.askfeedback.desktop`. Expect one entry, account `workspace-key`. After a rotation there must be no `workspace-key-pending` entry left.
  - US-004-AC6: the same on Windows (Credential Manager › Windows Credentials).
  - Window checks on a Test build (not manual criteria, but not seen here): quit with the window on a second monitor, unplug the monitor, relaunch; the window must open centred on the main screen. Launch the app twice; the first window comes forward and no second window opens.
- Watch out:
  - Seen here only under Xvfb: launching the debug build twice, the second process exits in about 0.1 s and the first keeps running. Without the plugin the second keeps running. Whether the first window comes forward was not seen.
  - The desktop Playwright suite now starts `npm run db:reset:local && npm run dev:relay` on port 8787, like the audience suite. Run the two suites one after the other (test:all does).
  - Fixture IPC mock (`e2e/desktop/fixtures.ts`) has an in-page credential store; `test.use({ storedKey })` sets the key present at launch.
  - Unknown-key e2e tests count as failed attempts on the local relay (4 per run); the db reset at start clears them.
  - S7: Home must read items through `useSession().api`, poll with `usePoller` (10 s), and use `homeCache`. Any 401 is handled; do not catch it to retry.
- Review fixes (owner decisions, same session):
  - US-086-AC2 and US-086-AC3 are PARTIAL: the layout and no-"Preview:" tests cover Connect, Home and Settings only. S8 adds class live and S9 adds builder and event live to `e2e/desktop/layout.spec.ts`.
  - Global 401 handler (`src/session/Session.tsx`): acts only on `KEY_INVALID`; ignores a 401 whose request carried a key that is no longer in memory; re-reads the store and adopts a newer key if one is there; with a `workspace-key-pending` entry it verifies that key first (200 commits it, 401 deletes it and disconnects, no answer keeps both entries for the next launch and shows Connect without deleting). The client passes the key each request carried to the handler.
  - The Settings status poller is paused while a rotation is in flight.
  - Key redaction (`redactKeys` in shared, `redact` in Rust, same rule): any run of key characters and dashes with 16+ key characters is redacted whole, so keys glued to letters (`UK7QM…`, `keyK7QM-…`) are caught; spaced keys are runs of 4+ space-separated 4-character groups.
  - US-004-AC5/AC6 owner steps unchanged; US-086-AC4 and US-087-AC4 accepted by the owner as unit-tested rules (LEDGER open item).

## S07 · Desktop: Home, item management, connectivity and Google banners · 2026-12-01
- Shipped: US-012 (AC3–AC7), US-013 (AC1, AC2, AC6, AC7, AC8), US-014 (AC3, AC4), US-015 (AC1, AC4), US-016 (AC1, AC3; the AC2 desktop half: Archive disabled with "Stop the session first."), US-017 (AC1), US-018 (AC1–AC4), US-019 (AC1–AC3), US-077 (AC1–AC4), US-078 (AC1–AC5), US-079 (AC1–AC4). Shared: `savedAnswers` plural rule.
- Not closed: none of the automated criteria in scope. PARTIAL (screens that do not exist yet): US-077-AC2 covers New/Create, Rename, Archive, Delete and Rotate key; Start and Stop are S8/S9 (they must use `useConnectivity().needsServer`, text `NEEDS_CONNECTION`). US-018-AC1/AC2 open the S6 placeholder item screens; S8/S9 replace the body. US-078-AC1/AC2 banner reads the Google state from Home and Settings polls only; S8/S9 live feeds must call `reportGoogle` (see Layout). US-086-AC2/AC3 now also cover Create dialog and the item screen; builder/live are still S8/S9.
- Checksum: 153/387 automated criteria covered, 234 uncovered; 0/22 manual checks recorded.
- Layout:
  - `src/home/`: `Home.tsx` (B1), `ItemCard.tsx`, `CreateDialog.tsx`, `useHomeItems.ts` (10 s poll of `/api/items`, plus a best-effort `/api/status` for the Google banner), `cache.ts` (whitelist: no key, no URLs, no codes), `homeNotice.ts` (one-shot "deleted on another computer" message).
  - `src/items/`: `itemsApi.ts` (every item call goes through `api.request`), `useItem.ts` (10 s poll of `/api/items/:id`; 404 goes Home with the message; `update()` shows a rename at once), `ItemHeader.tsx` (back link, title, inline rename, More menu, confirmations, sheet-missing banner). S8 and S9 render `<ItemHeader item={item} title={name} />` at the top of their screens (see `screens/Placeholder.tsx`).
  - `src/banners/`: `Banner.tsx` (brick, amber; role=status), `Connectivity.tsx` (`ConnectivityProvider`, `useConnectivity`, `useReportPoll`, `StatusBanners`, mounted once in `App.tsx`), `copy.ts`.
  - `src/settings/StatusSection.tsx`: Settings › Status.
  - Live screens: call `useReportPoll(poll)` for their poll and `reportGoogle({state, pendingWrites, lastSuccessAt})` from the live feed's `google` field; use `useConnectivity().needsServer` as `title` and `disabled` on Start, Stop and anything else that writes.
- Decisions made inside the brief's limits:
  - RT8W3H: the relay seed has 5 questions, board B1 says 6. The shared fixture (`homeItems`) already holds the board's 6, so desktop component tests assert the board lines exactly. The e2e against the real local relay computes that one card's meta from the relay's count (5) and asserts the other five exactly. `fixtures/` and the relay seed were not touched.
  - Banner colours are not on any board: brick uses the brick token on a light brick tint, amber uses `#fff4d6`/`#b7791f`/`#5c3b00`. Owner can restyle; they are CSS classes `.banner-brick`, `.banner-amber`.
  - Banners use `role="status"`, so they never collide with the single `role="alert"` S6 screens use for errors.
  - Google banner shows only for `degraded` and `needs_reconnect`. `ok` with waiting writes > 0 shows no banner; `fake` (test mode) shows none.
  - Reachability is optimistic: controls are enabled until a poll fails. Controls that need the server get `disabled` and `title="Needs a connection to the server."`.
  - Cached Home (offline launch) marks every card "Status unknown" while the list is the cached one; this includes the moment before the first answer on any launch with a cache.
  - Unarchive on Home applies the change locally at once; the next poll confirms it.
- S6 tests changed (assertions kept, Home now sends requests): `App.test.tsx` (3 tests), `screens/Connect.test.tsx` (2), `screens/Settings.test.tsx` (1) filter or answer `/api/items`/`/api/status`. `session/race.test.tsx` US-008-AC4 was flaky on main too (5 of 15 runs alone). Cause: the test's `release` handle was overwritten by the third status poll that the Settings poller sends when it restarts after the rotation, so the 401 answered a request carrying the NEW key (a legitimate disconnect). Fixed in the test only (only the second poll is held back); 0 failures in 25 runs, 4 of 4 full desktop runs green. No assertion weakened; no app code bug.
- New setup the owner must do: none. No new environment variables. No migrations.
- Owner checks now possible (not manual criteria; not seen here, no screen): look at Home at 1024×640, 1280×800, 1920×1080 on the Mac; the brick and amber banner colours; the card hover and click-anywhere-on-card behaviour; More menu position; the Create dialog.
- Watch out: `session/homeCache.ts` now writes `localStorage['home-cache']` (outside the S7 file scope, unavoidable: S6 owned the module). Home shows a stale-status flash ("Status unknown") on launch when a cache exists.
## S04 · Relay: Google drivers, write queue, retries, status, housekeeping · 2026-12-01
- Shipped: US-017 (AC4), US-025 (AC4), US-030 (AC4), US-065 (AC1–AC4), US-066 (AC1–AC5), US-067 (AC1, AC3), US-068 (AC1–AC3), US-069 (AC1–AC8), US-070 (AC1–AC4), US-071 (AC1–AC3), US-072 (AC1, AC2), US-073 (AC1–AC4), US-076 (AC1), US-088 (AC2), US-089 (AC1–AC3), US-090 (AC1, AC2).
- Not closed: none of the automated criteria in scope.
- Checksum: 215/387 automated criteria covered, 172 uncovered; 0/22 manual checks recorded.
- Layout (`apps/relay/src/sheets/`): `driver.ts` (SC-12 interface, `SheetsError`, the contract op shape), `fake.ts` (D1 `fake_sheets`), `real.ts` (OAuth, Drive v3, Sheets v4), `ranges.ts` (fixed A1 ranges, SC-4 next free "(n)"), `rows.ts` (SC-8 values), `select.ts` (`driverFor`, `missingGoogleSettings`), `flush.ts` (engine, lease, cron), `state.ts` (google_state, `googleStatus`, `redact`), `housekeeping.ts` (purge, keep-alive), `dev.ts` (`/__dev/sheets`), `schedule.ts` (`scheduleFlush` = `ctx.waitUntil(flushItem(…, {coalesce: true}))`).
- Decisions made inside the brief's limits:
  - Job order per item: create_spreadsheet, rename_spreadsheet, ensure_tab, then rows of each sitting (oldest first). A job still backing off holds the jobs and rows after it. ensure_tab waits for the spreadsheet without counting an attempt.
  - Creation uses the item's current name and marks every rename queued so far done; one rename call covers all queued renames.
  - Rows: up to 50 pending rows of a sitting per `writeRows` (owner decision after the CPU measurement; PRD allows up to 200), grouped into runs of consecutive row numbers, each to a fixed range (`'1 Dec 2026'!A2:D41`), `values:batchUpdate` with `valueInputOption=RAW`. A failed batch backs off every row in it; a sitting with any row backing off waits whole, so new rows never hit Google during a backoff. Up to 5 batches per sitting per flush.
  - Lease: `items.flush_lease_until = now + 30 s`, taken with one conditional UPDATE, released only if still ours. A submission's flush waits 1 s (test seam `sleep`) so rows arriving together share one write, then goes round again (max 3 rounds) for rows that arrived while it held the lease.
  - Cron: items with work the flush can do now (first pending job due, or a sitting with a tab whose rows are all due), oldest due first, 10 per run; items with `spreadsheet_state = 'missing'` are skipped.
  - google_state holds `ok` or `needs_reconnect`; `degraded` is derived on read: a failure at or after the last success and a pending row older than 60 s. Missing Google secrets show `needs_reconnect` with `Google settings missing: <names>` and nothing is called.
  - Auth errors leave jobs and rows untouched (no attempt counted), so they flush on the first cron after a successful probe. The probe runs at most every 10 minutes, counted from the last probe (or the failure).
  - Error mapping (real driver): 401 → retry once with a fresh token, then `auth`; 429 or a 403 with a rate-limit reason → `rate`; 404 and other 403 → `not_found`; 400 "Unable to parse range" → `tab_missing`; other 400 → `invalid` (backs off like transient); 5xx and network errors → `transient`. `not_found` from createSpreadsheet means the Drive folder is gone: the folder cache is dropped and the job backs off (the item is not marked missing).
  - Every stored `last_error` goes through `redact` (secret values, `ya29.…`, `1//…`, `Bearer …`), 300 characters max. Logs carry error names or kinds only. The cached access token lives in `kv` key `google.access_token` (as SC-15 says); the folder id in `drive.folder_id`.
  - Purge (US-089): one batch, kv write then delete. Before deleting, it adds the sitting's purged figures to `kv` key `purged:<sittingId>` (`lastAny`, `lastVisible`, `visible`); live adds them back, so class `count` and both kinds' `lastAt` stay the same after a purge (S3 carried item). Home counts come from `sittings` and never move. No migration.
  - Dev surface: `/__dev/sheets` and `/__dev/sheets/faults` exist only with `ENVIRONMENT=development` and `GOOGLE_DRIVER=fake`, no key, and carry `X-Dev-Surface: fake-google`. Fault body `{kind, untilMs, methods?}`; `{kind: null}` clears. The fault is stored in `fake_sheets` row (`__fault__`, 0). The fake's URL for a spreadsheet is `<PUBLIC_BASE_URL>/__dev/sheets?spreadsheet=<id>`.
  - The fake mirrors Google where the engine can tell: new spreadsheets get "Sheet1" (sheetId 0), writes address tabs by title, a sheetId is never reused. The real driver also leaves the default "Sheet1" tab in place.
  - Test seams added to `env.ts` `TEST_HOOKS` (development only, functions only): `fetch` (real driver), `sheets` (wraps the driver), `sleep` (coalescing wait). Relay tests default `sleep` to an immediate resolve.
  - Hand edits in tests (`byHand` in `test/sheets-helpers.ts`) write `fake_sheets` directly: they stand for a person editing the spreadsheet in Google, not for relay state.
- Docs checked (developers.cloudflare.com and developers.google.com are blocked in this container, so the same content was read from these sources):
  - Cloudflare cron dialect: cloudflare-docs repo, `src/content/docs/workers/configuration/cron-triggers.mdx` (source of developers.cloudflare.com/workers/configuration/cron-triggers/): "Cron Triggers execute on UTC time"; weekdays "1-7, case-insensitive 3-letter abbreviations"; "Days of the week go from 1 = Sunday to 7 = Saturday … you may prefer to use the three-letter abbreviations (e.g. `SUN` rather than 1)". So `5 19 * * SUN` is Sunday 19:05 UTC.
  - Google request shapes: the discovery-generated clients `@googleapis/sheets` 18.1.3 (v4: `POST /v4/spreadsheets/{id}/values:batchUpdate` with `valueInputOption` and `data[]`, `POST /v4/spreadsheets/{id}:batchUpdate` with `addSheet`, reply `replies[].addSheet.properties`, `GridProperties.frozenRowCount`) and `@googleapis/drive` 27.1.0 (v3: `POST /drive/v3/files`, `PATCH /drive/v3/files/{fileId}`, `parents`), and `google-auth-library` (`refreshTokenNoCache`: `POST https://oauth2.googleapis.com/token`, `grant_type: 'refresh_token'`). Nothing found disagrees with the PRD. Not confirmed from Google's own pages: the exact 400 text "Unable to parse range" (taken from the PRD) and the 403 split. Owner: worth one look at a real error during the first real run.
- CPU (8.12 risk), measured in local `wrangler dev` (DevTools profiler over the inspector, sampling 50 µs, fake driver): one every-minute cron run that writes 200 queued rows in one `writeRows` took 19.9–33.1 ms of sampled CPU over six runs (wall 26–49 ms). Same run with 0 rows: 2.8–5.6 ms; 50 rows: 5.1–11.5 ms; 100 rows: 30.1–38.1 ms. Most samples are in the local D1 client (`toJson`, `_send` in `cloudflare-internal:d1-api`) and the fake driver's whole-tab JSON rewrite; the relay's own row building and ranges are about 1–3 ms. This is over the brief's 5 ms line. Owner decision: `BATCH_ROWS` = 50 (`apps/relay/src/sheets/flush.ts`); 50 still meets US-069-AC3 ("up to 200"). Re-measure on the real Worker after cutover. Script: kept out of the repo; rerun steps: `npm run build:audience`, `npm run db:reset:local`, `npm run dev:relay -- --inspector-port 9229`, queue 200 rows behind a `writeRows` fault, clear it, wait past the backoff, call the cron while profiling.
- New setup the owner must do: none new beyond SC-11. For CUTOVER: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` as production secrets (OAuth client with scope `drive.file`); without them the relay keeps working and shows "Google settings missing: …". `DRIVE_FOLDER_NAME` var (default `Ask & Feedback`). The two new cron triggers deploy with `wrangler.jsonc`.
- Migrations written, not applied remotely: none.
- Owner checks now possible: none in scope (no manual criteria). Worth doing on the first real deploy: let one submission flush and open the spreadsheet; check the header row is frozen and a `=1+1` question shows as text.
- Watch out:
  - In `wrangler dev`, `/__scheduled` is served by the assets SPA fallback; trigger crons with `/cdn-cgi/handler/scheduled?cron=*+*+*+*+*` instead. `wrangler dev` needs `npm run build:audience` first (assets directory). Restart `wrangler dev` after `npm run db:reset:local`.
  - Starting a sitting or creating/renaming an item does not schedule a flush (those routes are outside S4's scope); their jobs run on the next cron (≤ 1 minute) or with the first submission.
  - A cron run can still exceed 50 outbound requests in a rare case: 10 brand-new items in the same minute each need folder/create/tab/write calls (about 5 each with the real driver). Typical runs use 1–2 per item.
  - `spreadsheet_state = 'missing'` has no way back yet (no route sets it to ready again); its rows stay queued. Whoever builds the reconnect/recreate flow clears it.
  - The S2 status test now seeds `google_state` as `ok` with a later failure (the row never stores `degraded`).
- Owner-accepted after the gate: `apps/relay/src/env.ts` (test seams `fetch`, `sheets`, `sleep`) and `apps/relay/src/index.ts` (mounts `/__dev/sheets`) changed outside the literal FILE SCOPE.
## S05 · Phone pages: every audience state · 2026-12-01
- Shipped: US-051 (AC1–AC6), US-052 (AC1–AC4), US-053 (AC1–AC4), US-054 (AC1, AC2), US-055 (AC1–AC6), US-056 (AC1–AC4), US-057 (AC1–AC4), US-058 (AC1–AC3), US-059 (AC1, AC2), US-060 (AC1–AC4), US-061-AC2, US-062 (AC1, AC2), US-063 (AC1–AC3), US-064 (AC1–AC7), US-085-AC4, and the phone half of US-092-AC6. Shared: `clipToLimit`, `trimmedNotice`, `requiredNotice`, `missingRequiredIds`.
- Not closed: US-064-AC8 is manual (owner). Nothing else in scope is open.
- Layout (`apps/relay/audience/src/`): `App.tsx` (route, lookup, kind redirect, title), `lib/api.ts` (the only network code, 10 s timeout, zod parse before every POST), `lib/draft.ts` (sessionStorage draft `af.draft.<CODE>`, localStorage thank-you `af.done.<CODE>`), `lib/ids.ts` (device ID `af.device`, `randomHex32`), `lib/useLimited.ts` (limit and IME rules), `screens/ClassPage.tsx` (B9, B10, B13, B16), `screens/EventPage.tsx` (B11, B12, B14, B18, FORM_CHANGED), `screens/Notices.tsx` (B13, B14, B15, B17), `fonts/` (DM Sans 400/500/700 and Libre Baskerville 400, latin woff2 from the @fontsource packages, OFL licences beside them; no runtime dependency). Specs: `e2e/audience/us-*.spec.ts`; helpers in `e2e/audience/helpers.ts`.
- Decisions inside the brief's limits:
  - The draft (with its `submissionId`) is created when the compose view first shows, kept in sessionStorage, and removed only on success. "Ask another question" and "Send another response" create a new one. A reload keeps the id, so a retry after a reload is still a retry.
  - Restoring answers (after SESSION_CLOSED, reload, or "Load new version") keeps an answer only when the question id exists with the same type; choice answers are also dropped when the option no longer exists.
  - A single character typed at the limit is ignored; any longer insert (paste) is cut to the limit with "Trimmed to N characters."; during IME composition nothing is cut and the limit applies at composition end. Counter turns brick 20 code points before the limit (280 of 300, 1980 of 2000).
  - Event counters show from 80% of the limit (240 of 300, 1600 of 2000).
  - 422 with no usable message and any other 4xx show the relay's `error.message`, else "This can't be sent. Check what you typed and try again." A body the shared schema refuses is never sent (same message).
  - FORM_CHANGED hides Submit and shows only the banner and "Load new version" (reloads the lookup; answers come back by the restore rule).
  - Class pages have no thank-you memory; only events remember a sent response (per code, per sitting id).
  - Fonts are separate files (`assetsInlineLimit: 0`), so they never count towards the 150 KB. Measured: HTML+JS+CSS gzipped 94 066 bytes (91.9 KB of 150 KB).
  - Straight apostrophes everywhere (PRD text), boards use curly ones.
- Tests that cannot see everything: IME is simulated with composition and input events (WebKit has no real IME driver). JS-off is asserted from the parsed document plus a screenshot that differs from the same page without the message, because Playwright cannot query a page with scripting off.
- New setup the owner must do: none. No new environment variables. No migrations. `axe-core` (test-only, not in the bundle) was added to `apps/relay/audience` devDependencies.
- Owner checks now possible (not seen here, no screen or phone):
  - US-064-AC8 (manual): open `/c/<class code>` and `/f/<event code>` on the oldest iPhone (iOS 15.0–15.3 if one exists: `:focus-visible` and `overflow-wrap:anywhere` degrade there) and the oldest Android, run a full send and a full submit, note OS and browser versions in MANUAL-CHECKS.md.
  - Look at all states once on a real phone: fonts, the maroon bar, radio and checkbox marks, the brick counter, keyboard behaviour on the question box (iOS must not zoom: font is 17 px), real IME typing past 300 characters.
- Watch out: `npm run test:e2e:audience` needs the `wrangler dev` port 8787 free. Real-relay tests send to the seeded class and event (rate limit: 60 per minute per address per item).
- S05 deviations (owner-accepted, no change):
  - US-058-AC2: "revisiting the same code during the same sitting" is read as: this device already sent a response for that code and sitting (localStorage `af.done.<CODE>` = sitting id).
  - Fallback text "This can't be sent. Check your answers and try again." (event) and "…what you typed…" (class) when the shared schema or `checkAnswers` refuses a body the phone built; the body is never sent.
  - A 429 on the item lookup shows B15 ("Error: server returned 429"), like any other failed lookup.
  - Reload after "Send another response" shows the thank-you page again until a new response is sent (the memory stays until overwritten).
  - 5xx on submit shows the boards' B16/B18 body text ("No connection. … still here …") plus the technical line "Error: server returned <status>".

## S08 · Desktop: class host screen, QR wiring, keep-awake · 2026-12-01
- Shipped: US-020 (AC4, AC5), US-022 (AC5), US-023 (AC3), US-024 (AC4), US-026 (AC2, AC3), US-027 (AC2–AC6), US-028 (AC2, AC3), US-029 (AC1–AC3), US-030 (AC1, AC2), US-031 (AC1–AC3), US-032 (AC1–AC3), US-033 (AC4, AC5), US-034 (AC3), US-039 (AC1), US-076 (AC2), US-087 (AC2). Carried items: S1 fullscreen double-click race (Rust `EnterGate` + disabled button), US-037-AC3 exit chip on item screens, US-086-AC2/AC3 class live in `layout.spec.ts`, US-077-AC2 Start/Stop offline, US-078-AC1/AC2 Google state from the class live polls.
- Not closed: none of the automated criteria in scope. PARTIAL (screens that do not exist yet, S9): the chip, `ItemHeader`, `StartStopButton`, `ShowQrButton`, `OpenSpreadsheetButton`, `StoppedBanner` are written for reuse, but only the class screen uses them. US-077-AC2/US-078/US-086-AC2/AC3/US-037-AC3 for the event builder and event live are S9's. US-033-AC4 "closes when the app quits" is only a process exit (no test can see it): owner check below.
- Checksum: 238/387 automated criteria covered, 149 uncovered; 0/22 manual checks recorded (after merging S4/S5 into main this will be higher; run `scripts/coverage_check.py`).
- Layout:
  - `src/class/`: `ClassScreen.tsx` (B2), `useClassLive.ts` (one 2 s poller of `/live?after=<cursor>`; the cursor and the held questions survive `paused`; a different sitting id is re-read from `after=0`; `reset()` on Start, `refresh()` on Stop, `dropQuestion()` after Hide), `class.css`, `class-test-utils.ts` (stub relay for the live feed).
  - `src/session/`: `sessionApi.ts` (live, start, stop, hide), `StartStopButton`, `ShowQrButton` (opens/focuses, then re-reads `/api/status` every 10 s while its window is open and pushes name/address changes with `qr_update`), `OpenSpreadsheetButton` + `spreadsheet.ts` (allowlist `https://docs.google.com/spreadsheets/`, then `plugin:opener|open_url`), `StoppedBanner`, `openSessions.ts` (store: the live screen shown, QR windows opened, items last seen open), `SessionKeeper.tsx` (mounted in `App`: pushes keep-awake and "open session shown" to Rust, hears `qr-closed` and `quit-requested`, asks the quit question).
  - Rust: `keepawake.rs` (one display assertion through the `keepawake` crate, `Driver` trait, released by Drop, at `RunEvent::Exit` and when `main` is destroyed), `quit.rs` (`decide`, `open_session_set`, `app_quit`; `ExitRequested` without a code is held back while a session is shown and `quit-requested` is emitted), `qr_sync.rs` (`qr_update` sets the window title and emits `qr-update`; `qr_close`; `qr-closed` when a `qr-*` window is destroyed). `tauri-plugin-opener` registered; capability `opener:allow-open-url` is scoped to `https://docs.google.com/spreadsheets/*`.
  - `packages/shared`: `itemUrl(base, kind, code)`.
  - S9 reuses: `<ItemHeader above actions below>` slots, the four session components, `useOpenState`/`openSessions.setScreen({itemId, open})` from its live screen, `useReportPoll` and `reportGoogle` from its live poll.
- Failing line first, per criterion (RED before code): screen tests all failed with `Unable to find role="button" and name /Show QR code/` (the class screen did not exist); hook tests `expected [] to deeply equal [ 'Question 3', … ]`, `expected +0 to be 1`; US-031 `expected [] to have a length of 1 but got +0` and `Error: not implemented`; QR wiring `expected [] to have a length of 1`; US-034 shared `expected '' to be 'http://localhost:8787/c/MN4K7Q'`; keep-awake/quit `expected undefined to be true`; Rust `panicked at keepawake.rs:133`, `quit.rs` asserts; S1 race `expected false to be true` (UI) and Rust `second call while the first runs is refused`.
- Guards shown red against a broken version: cursor never advances (`expected [ +0, +0 ] to deeply equal [ +0, 3 ]`), no dedupe (`'Question 2', 'Question 2'`), poller not stopped on cleanup (`expected 901 to be 1`), low-contrast counter label (axe `color-contrast: .counter-l`), bubble `maxWidth` 900 px (`Received: 638.48`), list `overflow: visible` (`Expected "auto" Received "visible"`).
- Decisions made inside the brief's limits:
  - Never run: status "Not started" (muted) and subtitle "Not started yet."; stopped with zero questions shows an empty list with the banner (no extra text). Auto-stop shows "This session stopped automatically after 12 hours." followed by the "Phones that scan…" half of the board banner.
  - The Hide button is always in the DOM (tab-reachable) and is shown by CSS on hover or `:focus-within`.
  - Keep-awake uses the display assertion only (`display(true)`), not idle or system sleep. It is held while the live screen shows an open session, or while a QR window the app opened is open for an item last seen open. If another laptop stops (or the 12 h auto-stop fires) while only the QR window is open here, this laptop keeps the hold until that window closes or the app quits: Home does not feed the store.
  - Quit: a user-initiated exit (`ExitRequested` with no code) is held back only while `open_session_set(true)`; Quit calls `app_quit`; Cancel does nothing. Quitting never calls Stop.
  - The class screen polls `/api/items/:id` (10 s, `useItem`) and `/live` (2 s). The Google banner follows the live feed (`reportGoogle` per poll).
  - A second `qr_fullscreen` for a label that is already entering returns `Err("fullscreen is already starting")`.
- Outside file scope (reported): `items/ItemHeader.tsx` (slots `above`/`actions`/`below`, the exit chip, `qr_close` on delete), `items/useItem.ts` (`qr_close` on a 404), `App.tsx` (class route, `SessionKeeper`), `home/home-test-utils.ts` (item screens answer `/live`), `test/harness.tsx` (`ipc` and `events` options), `native/keepawake.ts`, `native/opener.ts`, `native/qrSession.ts`, `src-tauri/src/qr_sync.rs`, `quit.rs`, `qr/QrScreen.tsx` and `QrWindowView.tsx` (the S1-review fix lives there; `qr-update` listener), `src-tauri/src/display/fullscreen.rs` (S1-review fix), `packages/shared` (`itemUrl`), `tests/config/desktop-contract.test.ts` (opener permission), `package.json`/`package-lock.json` (devDependency `axe-core` 4.14.1, needed for US-032-AC3), `Cargo.lock`.
- New setup the owner must do: none. No new variables. No migrations.
- Owner checks now possible (not seen here, no screen): US-032-AC4 (B2 at 1280×800 by eye), US-026-AC4 (lid closed 5 min), US-034-AC4 (phones at 3 m), US-039-AC2 (`pmset -g assertions` shows the display assertion during an open session and not after Stop); also: quit with an open session on a Mac (Cmd+Q) shows the question and Cancel keeps the app; closing the app with a QR window open closes it; the pulsing dot, bubble pop-in and hover Hide look right; the Open spreadsheet button opens the browser on the Mac.
- Watch out:
  - Run `npm run build:desktop` before running a single Playwright desktop spec by hand; `vite preview` serves the last build, so an old build makes a changed screen look green.
  - e2e class specs answer `/live` and the item's spreadsheet link with `page.route` (the seeded sittings are old and the seeded class has no sheet); everything else is the real local relay.
  - `openSessions` is module state: tests that touch it call `openSessions.reset()` in `afterEach`.
  - The first axe pass is limited to the rules `color-contrast, label, button-name, link-name, aria-allowed-attr, aria-valid-attr-value` (the criterion says contrast and label).

## S09 · Desktop: event builder and event live · 2026-12-01
- Shipped: US-021 (AC4, AC5), US-040 (AC1, AC2), US-041 (AC1–AC7), US-042 (AC1–AC3), US-043 (AC1–AC5), US-044 (AC1), US-045 (AC1, AC2, AC4, AC5, AC6), US-046 (AC2, AC3, AC4), US-047 (AC2), US-048 (AC2–AC5), US-049 (AC1, AC3), US-050 (AC1–AC4). Carried from S7/S8 and closed here: US-077-AC2, US-078-AC1/AC2, US-086-AC2/AC3, US-037-AC3 for the event screens.
- Not closed / PARTIAL: US-042-AC2 *by mouse drag*. Tested with synthetic DOM drag events only (no real mouse in a cloud session); Move up/down are fully tested. See the LEDGER open item (`dragDropEnabled` on Windows). Nothing else in scope is open.
- Layout (`apps/desktop/src/event/`):
  - `EventBuilder.tsx` (B5), `QuestionCard.tsx`, `formModel.ts` (pure draft rules: add, duplicate, remove, insert, move, switchType with remembered options, duplicate options), `formApi.ts` (GET form with the item, PUT form; `asForm` also reads the FORM_STALE `detail`), `autosave.ts` (`Autosaver`: 600 ms quiet, one PUT in flight, SC-10 backoff retries that also wait for 600 ms of quiet, FORM_STALE and SESSION_OPEN stop saving, `flush()` for Start), `useFormDraft.ts`, `builder.css`.
  - `EventLive.tsx` (B6), `useEventLive.ts` (one 2 s poller of `/live?after=0`, keeps only count, lastAt, open and sitting; Google state of every poll goes to `reportGoogle`), `useCountBadge.ts` (+N badge, 1.2 s; reduced motion), `event-live.css`.
  - Reused from S8: `StartStopButton`, `ShowQrButton`, `OpenSpreadsheetButton`, `StoppedBanner` (new `kind="event"` text), `ItemHeader` (back link, title, More, fullscreen chip), `openSessions.setScreen` from Event live.
  - Tests: `builder-test-utils.ts` (stub relay: GET item with form, PUT form with versions/FORM_STALE/SESSION_OPEN, event live feed, Start/Stop), `builder.*.test.tsx`, `EventLive.test.tsx`; e2e `e2e/desktop/event.spec.ts`, `event-helpers.ts`, additions to `layout.spec.ts`.
- Failing line first, per criterion (RED before code):
  - US-040-AC1/AC2, US-047-AC2: `Unable to find role="textbox" and name "Form title"`.
  - US-041: AC1 `Unable to find an accessible element with the role "button" and name "Add question"`; AC2/3/4/6/7 `Unable to find an element by: [data-testid="question-card"]`; AC5 `Unable to find an element with the text: No questions yet. Add your first question.`; shared `optionCountLabel`: `expected [ undefined, undefined, …(2) ] to deeply equal [ '0 options', '1 option', …(2) ]`.
  - US-043: AC1 `expected [] to deeply equal [ 'Option 1' ]`; AC2 `expected [] to deeply equal [ 'Friend or family', …(3) ]`; AC3 `Unable to find … name "+ Add option"` / `"Remove option"`; AC5 `Unable to find an element with the display value: Short answer text.`. AC4 failed with the pills missing (same file).
  - US-044-AC1: `expected 'false' to be 'true'`, `expected 'rgb(20, 107, 58)' to be 'rgb(184, 169, 143)'`.
  - US-042: `Unable to find an accessible element with the role "button" and name "Drag to reorder"` / `"Move up"` / `"Move down"`.
  - US-045: AC2/AC5 `expected [ { kind: 'fetch', …(4) } ] to have a length of +0 but got 1` and `… length of 1 but got 2`; AC4 `Unable to find an element with the text: These questions were changed on another computer…`; AC6 `at 2000: expected [ … ] to have a length of 2 but got 1`, `Unable to find an accessible element with the role "dialog"`.
  - US-046: AC2 `Unable to find an element with the text: Questions are locked while responses are being collected…`; AC4 `Unable to find an element with the text: Your last change wasn't saved because the session started.`; AC3 and every Event live test (US-048/049/050, US-077-AC2, US-078, US-037-AC3, US-039-AC1): `Unable to find role="button" and name /Show QR code/` (29 failed).
  - US-021-AC4/AC5: `Unable to find an accessible element with the role "button" and name /Start collecting responses|Starting…/` (8 failed).
  - Passed on their first run (basic autosave already existed from the US-040 commit; the header already carried the chip): US-045-AC1 (2 tests), "leave with nothing unsaved", US-037-AC3 on the builder, the "drop with no drag" test. Shown red by deliberate mutation instead: debounce 300 ms (6 tests fail), failed header text, saved header text (5 fail), always ask before leaving, drop without drag (`move(Math.max(0, from), to)`).
  - Guards shown red against a broken version: no in-flight guard (US-045-AC5), no quiet check on retry, FORM_STALE treated as a failure, SESSION_OPEN treated as a failure, undo kept 6 s, badge on first load, Edit questions enabled while open, reduced motion ignored, choice→choice dropping options, layout (`gap: 420px; flex-wrap: nowrap` on the Event live actions: `Error: Edit questions right`, 6 failed). The mutation "badge across sittings" survived; its test (`a new sitting holding more responses…`) was added and fails against it.
- Decisions made inside the brief's limits (conservative):
  - Questions are saved with client-minted IDs (`fqn_…`); the relay keeps known IDs and gives other ones a new ID per save (LEDGER item).
  - The description is a two-row `textarea` (500 code points can be long), not the board's one-line input.
  - Header save text adds "Not saved yet." for an empty title, FORM_STALE and SESSION_OPEN (PRD only names the three states of US-045-AC1). "Changes save as you type" (board) shows before the first edit and while an edit waits for its 600 ms.
  - An empty form title blocks the PUT (relay requires 1–120), the rest of the draft keeps waiting; Start then says "Changes not saved yet. Try again in a moment."
  - Leaving: the back link asks ("Changes not saved yet. Leave anyway?", buttons Cancel / Leave) while status is pending, invalid, saving, failed or stale. After a SESSION_OPEN answer it does not ask (the screen already said the change was lost). Archive/Delete from More are not guarded.
  - The locked view shows when the 10 s item poll says `open` or when a save returns SESSION_OPEN. It lists the questions (and options) as plain text.
  - Undo of a delete selects the restored card; Delete selects the previous card (the next if it was first); a second delete replaces the message and only the latest can be undone.
  - Duplicate options: empty options are not "duplicates" of each other (Start reports them as an empty option instead).
  - FORM_INVALID selects and highlights `detail.questionIndex`; the highlight lasts until the next edit. An index the form does not have highlights nothing.
  - The builder's Start is disabled offline ("Needs a connection to the server.") and hidden in the locked view.
  - Edit questions on Event live is disabled until the first poll answers, and while open (tooltip "Stop the session to edit questions.").
  - Event live keeps nothing but count, lastAt, open and sitting from `/live`; any other field (answers) is dropped at the hook. The Event live screen-name is "Event" (an S7 test reads it).
  - US-048-AC2: no badge on the first load, after a new sitting appears, or on a fall; a rise of N between two polls of the same sitting shows "+N" for 1200 ms, replacing any badge still showing.
  - US-039-AC1 for events: Event live feeds `openSessions` like the class screen (test added).
- Outside file scope (reported): `apps/desktop/src/App.tsx` (routes), `apps/desktop/src/session/StoppedBanner.tsx` (event wording), `packages/shared/src/meta.ts` + `packages/shared/test/meta.test.ts` (`optionCountLabel`: "1 option" / "k options"), `LEDGER.md`.
- New setup the owner must do: none. No new variables, migrations, dependencies or permissions. Drag and drop is native HTML5 (no library).
- Owner checks now possible (not seen here, no screen, no real mouse):
  - Drag a question card by its handle on the Mac build and on Windows; if Windows ignores it, set `dragDropEnabled: false` on the main window in `tauri.conf.json` (LEDGER item).
  - B5 and B6 by eye at 1280×800 against the boards (fonts, the badge motion, the green Required track).
  - Two laptops: edit the same event on both and watch "These questions were changed on another computer…" and Load latest; start on one while the other edits: "Your last change wasn't saved because the session started."
  - Real phone response → the "+1" badge and "Latest response at …" on Event live.
- Watch out:
  - Desktop component tests need the form load and the store subscription to settle before the first keystroke (`openEventCard` awaits an empty `act`).
  - Timing tests use margins (500/650 ms around 600) because Vitest's fake clock also follows real time (`shouldAdvanceTime`).
  - e2e event specs create their own events on the local relay (unique names) and delete them; run `npm run build:audience` and `npm run build:desktop` first.
- S9 gate item 9 (full suite): ACCEPTED BY OWNER (per the orchestrator). No single `npm run test:all` ended green; four runs on the final tree: (1) all layers green until desktop e2e, where S8 `class.spec.ts` US-032-AC2 failed once on chromium (focus ring on `body`); (2) audience e2e: 3 WebKit failures (S5 `us-062` 10 s test, `us-064-AC3`, `us-064-AC7`: "WebKit encountered an internal error"); (3) audience e2e: 2 failures (`page.goto` timeout, screenshot stability); (4) audience e2e: 1 failure (`us-064-AC3`, WebKit internal error). Alone on the same tree: audience 300/300, desktop e2e 112/112; shared, config, desktop unit, relay and Rust green in every run. Root-cause fix for the relay crash is in PR #14 (fix-e2e-relay-crash).
## Fix · Audience e2e relay crash on CI · 2026-12-01
- Root cause: `wrangler dev` 4.124.0 exits when its ProxyWorker loses the connection to the Worker because the client gave up mid-request. Its ProxyController reports `Error inside ProxyWorker` (cause `Network connection lost.`), DevEnv treats it as fatal, and the CLI prints only the cause's message, which is lost on the way (hence the bare `[WebServer] ✘ [ERROR]`). Every later test then gets ECONNREFUSED. The trigger seen locally was WebKit's back/forward in US-053-AC3 cancelling `GET /x/nothing`; any page closed with a request in flight can do it, so it was timing-dependent (about 1 run in 4–7 here; the US-060-AC2 failure on CI was just the first test after the exit).
- Fix: the relay's `wrangler` devDependency is now 4.129.1, the first release that logs the error ("the affected request failed; the dev server continues") and keeps serving. `@cloudflare/vitest-pool-workers` 0.23.0 (latest) still pins wrangler 4.124.0 and gets its own nested copy for `npm run test:relay`; the "one wrangler" pin note under S00 no longer holds.
- Guard: `e2e/audience/us-085-dev-server.spec.ts` (US-085-AC3) drops three half-sent POSTs and checks `/api/health` for 3 s; it fails on 4.124.0 with the same bare error. Expect `✘ [ERROR] Error inside ProxyWorker …` and `Uncaught Error: Network connection lost.` lines in its output: they are the logged, non-fatal case.
- CI: the Playwright job uploads `~/.config/.wrangler/logs` and `test-results` as `playwright-failure-evidence` when it fails (US-093-AC2 test). Note wrangler writes its log file asynchronously, so a crash can still cut the last entry; the Playwright error context is the other half.
- Proof: 4 full CI-style runs here after the fix (`npm run test:e2e:audience`, 2 workers, clean `.wrangler`): the relay never exited (0 fatal errors; the only ProxyWorker errors were the guard's own 6). 2 runs fully green (302/302); 2 runs had one WebKit failure each with the server alive: US-062-AC1 (fake clock: B15 not shown 200 ms after 9.9 s) and US-064-AC7 (`page.goto: WebKit encountered an internal error` right after `reset()` closed a page). Earlier runs also showed US-064-AC3 (same WebKit internal error) and US-064-AC5 ("screenshot is stable", also red once on main CI). Not closed here: they are WebKit-side timing flakes, not the relay, and the brief forbids retries or weakening.
- Watch out: `npm run test:config` builds the audience app inside Vitest (`NODE_ENV=test`), which leaves a development React build in `apps/relay/dist/public` (155 KB gzipped, StrictMode double lookups). Running Playwright straight after it without `npm run build:audience` gives false US-051-AC1, US-062-AC2 and US-085-AC4 failures. `npm run test:e2e:audience` rebuilds first, so CI and `test:all` are not affected.
- S9 review fixes: the leave question ("Changes not saved yet. Leave anyway?") is asked on the back link only (Archive/Delete from More and other navigation are not guarded). A failed save's retry does not wait for a quiet period when no one is typing; when someone is typing it does. A stale form freezes every card control (pills, Required, Delete, Duplicate, Move, options, drag) and `Autosaver.edit` refuses edits while stale or locked. `hasDuplicateOptions` now lives in `packages/shared/src/form.ts`; `screens/Placeholder.tsx` (unused) was deleted.

## S10 · Updates, release pipeline, installers, INSTALL.md · 2026-12-01
- Built: updater plugin (Rust `tauri-plugin-updater` 2.14, no JS package; the UI calls `plugin:updater|check` and `plugin:updater|download_and_install` through `invoke` in `apps/desktop/src/update/native.ts`). Endpoint `https://github.com/mdalfianahmad/askfeedback/releases/latest/download/latest.json`; `plugins.updater.pubkey` is `keys/updater.pub` byte for byte (config test). Capability `src-tauri/capabilities/updater.json`: main window only, check + download-and-install only.
- Update flow (`update/UpdateProvider.tsx`): check at launch and every 6 h (`CHECK_INTERVAL_MS`), quiet on failure. Banner on Home "Version {v} is ready. Restart to update." with Restart now / Later. Nothing downloads before Restart now. Restart now is disabled with "Finish or leave the live screen first." while `openSessions` shows an item screen, any QR window this app opened, or a fullscreen QR (from `qr-fullscreen-changed`, cleared by `qr-closed`). Install, then `app_restart` (new Rust command in `quit.rs`; sets the quit-confirmed flag so the US-087-AC2 question is skipped). Any failure: "The update couldn't be installed. You can keep using this version." + `Update error: …`. Settings › App (`settings/app-section.tsx`): version, Check for updates → "You're up to date." / banner / "Couldn't check for updates. Try again later." + technical line. Later hides the banner until a newer version or a Settings check.
- Bundle: `macOS.minimumSystemVersion` 12.0, `signingIdentity` "-"; NSIS `installMode` currentUser, `webviewInstallMode` embedBootstrapper; `createUpdaterArtifacts` true; Windows updates install in passive mode. Main window `dragDropEnabled: false` (S9 carried item: WebView2 HTML5 drag).
- `serde_json` added to the desktop crate: `generate_context!` needs it once `tauri.conf.json` has a `plugins` block. No other new dependency.
- `.github/workflows/release.yml` (manual only): `check` job (version input must equal `apps/desktop/package.json`, plain MAJOR.MINOR.PATCH; `VITE_RELAY_URL` must be a non-local https URL or it fails with `::error::`), then `macos` (universal, `APPLE_SIGNING_IDENTITY=-`, codesign -dv must report `Signature=adhoc`), then `windows` (`--bundles nsis`, `updaterJsonPreferNsis`). Both write the CSP overlay with `node csp.mjs --write-overlay` and pass `--config src-tauri/gen/tauri.csp.json` (same path as `npm run tauri:build`; S0 carried item). tauri-action `tagName: v__VERSION__`, `releaseDraft: true`, `includeUpdaterJson: true`. Windows runs after macOS so both add to one draft and one latest.json. Names used: secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, built-in `GITHUB_TOKEN`; variable `VITE_RELAY_URL`. No VITE_DIAGNOSTICS.
- ci.yml coverage job: second step `npm run coverage -- --release`, continue-on-error.
- Owner handover (also in INSTALL.md › Releasing): (1) add repository secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and variable `VITE_RELAY_URL` (https relay URL, after cutover); (2) run Test build once (US-080-AC5); (3) run Release with 0.1.0 (US-093-AC5), check the draft holds .dmg, -setup.exe, .app.tar.gz, .sig files and latest.json with darwin and windows entries, then publish (the tag v0.1.0 appears on publish; drafts are invisible to the updater); (4) follow INSTALL.md on a fresh Mac and Windows and record wording (US-080-AC4, US-081-AC2, US-083-AC2, US-084-AC4); (5) second release 0.1.1 for the update checks (US-082-AC7/AC8).
- Unverified until the first Release run: that tauri-action accepts `--config <file>` in `args` and resolves it from `projectPath`; that the second job finds the macOS draft by tag instead of making a second draft; the macOS .app path `target/universal-apple-darwin/release/bundle/macos/Ask & Feedback.app` (same as Test build). If the run makes two drafts, add a create-release job and pass `releaseId`.
- Not checked by eye: the update banner and Settings › App section (no screen here); they reuse existing classes (`banner banner-amber`, `btn-primary`, `btn-secondary`, `row-actions`, `Alert`).
- Process: the updater dependency went into Cargo.toml before its target-environment contract test (`release-config.test.ts`, "the updater needs no webview API"); that test was shown red afterwards by planting `fetch(` in `native.ts`. US-082-AC6 and US-087-AC1 were already true on main; their tests were shown red by mutation (Cargo version 0.1.1; `tauri_plugin_autostart` comment in quit.rs).
- Still open (outside S10 file scope): `cargo test -p askfeedback-desktop` in ci.yml (S1 item; `npm run test:rust` already runs the whole workspace locally); the app itself still falls back to `http://localhost:8787` when `VITE_RELAY_URL` is empty (Session.tsx, S6 item) — release builds are now refused by the workflow, Test builds keep the fallback by design.

## Fix · Cutover build bugs (Test build run 46811495431) · 2026-12-02
- Windows: `apps/desktop/vite.config.ts`, `apps/desktop/vitest.config.ts`, `packages/shared/vitest.config.ts` and `tests/config/vitest.config.ts` took their root from `new URL('.', import.meta.url).pathname`, which is `/D:/...` on Windows, so `vite build` could not resolve `index.html`. All four now use `fileURLToPath(new URL('.', import.meta.url))` from `node:url`.
- macOS (and Windows): `tauri.conf.json` has `createUpdaterArtifacts: true`, so the bundler signs the updater bundle and fails with "public key found, but no private key" without `TAURI_SIGNING_PRIVATE_KEY`. Both Test build steps now pass `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` from secrets, as release.yml does.
- Guard: `tests/config/build-portability.test.ts` (runs in CI's `npm run test:config`): fails if any `vite*/vitest*.config.*` in the repo uses `.pathname` or reads `import.meta.url` without `fileURLToPath`; fails if any workflow step running `tauri:build` or `tauri-action` lacks either secret (step, job or workflow env). Both shown red before the fix.
- Not verified here: the Test build itself was not run (brief). Owner: re-run Test build; both jobs should now get past `vite build` and bundling. Needs the two repository secrets set (INSTALL.md › Releasing).

## Fix · Stale D1 placeholder test · 2026-12-02
- `tests/config/relay-config.test.ts` still expected the placeholder D1 id `00000000-…` after the cutover commit (76d1a50) set the real one in `apps/relay/wrangler.jsonc`, so CI's unit job was red on main. The test now checks the id is a lowercase UUID and not the all-zero placeholder, plus `migrations_dir: 'migrations'`. Shown red by planting the placeholder back. No relay file changed.

## Fix · More menu off-screen on narrow-ish windows · 2026-12-02
- Owner report (Test build, class "Khuluquna"): More's menu could not be read. At some widths (first seen at 1096 px; any name) `.item-title-row` keeps the title and actions on one line and wraps More alone to the left edge; `.menu` is `right: 0` with `min-width: 220px`, so it opened off the window's left side.
- Fix: `ItemHeader` measures the menu in a layout effect on open and adds `menu-left` (`left: 0; right: auto`) when its left edge is outside the window. Resets to right-aligned on close.
- Guard: `e2e/desktop/class.spec.ts` sweeps 1024–1920 px in 8 px steps with a long and a short name, both engines; checks the menu box is inside the window and Rename/Archive/Delete are each the topmost element at their centre. Red at 1096 before the fix.
- Checked by eye in Chromium at 1096 px (screenshot). Not checked in the real Mac app: owner, on the next Test build.
- Also fixed in this PR: US-032-AC2 (Tab order) failed about 1 run in 6 (11/60 locally on chromium; red on CI for #19 and #22). Cause, found by logging focus events: Show QR code, Open spreadsheet and More are disabled until the item loads, which can land after the feed; Tab then skipped them and fell off the page to `body`. `openSeededClass` now waits for More to be enabled. After: 60/60 chromium, 30/30 WebKit, desktop e2e 116/116. App behaviour unchanged.

## Ops · Google reconnect after cutover · 2026-12-02
- Owner's first Test build showed "Google access has stopped working". `google_state.last_error` was `Google 401 unauthorized_client`: the refresh token was minted for a different OAuth client than `GOOGLE_CLIENT_ID` (Playground test still passed). Owner redid part F; the banner cleared. Relay code unchanged (token exchange checked). SETUP.md part F now has the D1 query and the meaning of each error code.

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

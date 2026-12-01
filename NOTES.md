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
- Not closed: none of the automated criteria in scope. Gate items failing (owner decides): file scope (`apps/desktop/src/main.tsx`, `package-lock.json`, `Cargo.lock` changed); the macOS strategy (a) conflict below.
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
  - On macOS, Tauri's `set_fullscreen_on_monitor` is tao `Fullscreen::Borderless`, which calls `toggleFullScreen:`, i.e. native fullscreen in its own Space. Strategy (a) is therefore the native-Spaces path on macOS, which the S1 non-negotiable bans and US-035-AC2 requires first. Kept as specified; owner question raised. If the owner drops it, change `strategy_order(Platform::MacOs)` in `crates/display-logic/src/strategy.rs` and its test.
  - Playwright element screenshots inject a stylesheet that the app CSP blocks in WebKit; the e2e QR decode rasterises the rendered SVG markup in a blank page instead.
  - Tests that spawn `vite build` must drop vitest's `NODE_ENV=test`, or React's development build is bundled.
  - `QrFullscreenChip` is built and tested but not placed; S8 puts it on the item screens.

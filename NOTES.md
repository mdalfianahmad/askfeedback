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
- Not closed: US-092-AC6 "used by relay, phone and desktop" is only enforced structurally (apps depend on `@askfeedback/shared` and may not import `zod`); no route or form exists yet to call the schemas. S2 (relay routes) and the phone/desktop form sessions must parse bodies with `requestBodySchemas` and add tests that show it.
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
  - `Cargo.lock` is generated but not committed (outside S0 file scope); commit it when a session's scope allows.
  - `@cloudflare/vitest-pool-workers` is deprecated in favour of `@cloudflare/vitest-plugin`.
  - The desktop Playwright suite does not start a local relay yet; add it as a second `webServer` when a screen first calls the relay.
  - Type packages `@types/react`, `@types/react-dom`, `@types/node` were added without being named in the brief (needed for TypeScript strict).
  - Never put a criterion ID of another session in a comment: the checksum counts it as covered.

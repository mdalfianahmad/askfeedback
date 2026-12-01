# Ask & Feedback

Live audience Q&A and feedback. Tauri desktop host app, phone web pages, a Cloudflare relay, Google Sheets as the log.

## Stack (locked — do not relitigate)

- npm workspaces, Node 22 LTS (pre-installed in Claude Code cloud sessions), TypeScript strict everywhere.
- `apps/desktop`: Tauri 2 (≥ 2.12), Rust stable, React 19, Vite. `crates/display-logic`: pure Rust, no Tauri dependency.
- `apps/relay`: Cloudflare Worker with the Hono router, D1, Wrangler. The phone app (React, Vite) lives in `apps/relay/audience` and is served as static assets.
- `packages/shared`: formatters, validators (zod), API types. The only place time, text and key rules are implemented.
- Tests: Vitest (relay through `@cloudflare/vitest-pool-workers`), Playwright (WebKit and Chromium), `cargo test`.

## Where you run

You run in a Claude Code cloud session: Ubuntu Linux, a fresh clone of the repo, no screen. You cannot open the desktop app, see a monitor, use a Mac Keychain or build a Mac app. Anything that needs those is an owner check: say so, never claim it was seen. If Playwright reports missing browsers, run `npx playwright install webkit chromium`. If a download fails with "Host not allowed", stop and tell the owner which host.

## Files

- `PRD.md`: never read it whole. Print only what your brief names: `python3 scripts/prd_slice.py PRD.md "8.3 Shared contracts" "Area D"`.
- `TESTING.md`: harness, layers, principals, target-environment contract. Read the sections your brief names.
- `NOTES.md`: handoff. Read the last entry at start; append one entry at the end.
- `LEDGER.md`: add your session's row (branch, checksum summary line) in your PR.
- `design/boards/`: B0–B18 markup from the signed-off canvas. Copy text and colours from them; never ship "Preview:" controls.

## TDD (non-negotiable)

For each criterion in scope: write the test with the criterion ID in its name (`'US-012-AC3: …'`) or a `// @covers US-012-AC3` line, run it, paste the one failing line, then write the code, then run it green. Commit the test (`test(US-012): …`) before the code (`feat(US-012): …`). Cover the edge cases the criterion implies.

## Session rules

- First step: `git switch main && git pull`, then `git switch -c <session-branch>`. Never commit to main.
- Run targeted tests while iterating. Run `npm run test:all` and `npm run build` once, just before the PR. Use quiet reporters (`--reporter=dot`); never paste full logs.
- Never deploy, never run any `wrangler` command with `--remote`, never change Cloudflare, Google or GitHub settings or secrets. Write migration files; the owner applies them.
- Google is reached only through `SheetsDriver`. Local runs use `GOOGLE_DRIVER=fake`.
- No real key, token, password or secret in code, logs, tests, NOTES.md or commits (the PRD fixture key `K7QM-4TX9-WR2D-8HNB` is test data). Name environment variables, never values.
- Boundary tests run as the constrained principal: public routes with no Authorization header; denials with a wrong or rotated key. The direct-D1 seed helper is used only in test setup.
- Time is SGT through `packages/shared` only. Never `toLocale*` or `Intl` time zones.
- Adding a dependency or a browser/OS API: extend the target-environment contract first (TESTING.md section 5) and show it red in the engine that lacks it.
- Stop and ask before: a new dependency your brief does not name, a schema change, anything touching key auth, anything irreversible.
- Say plainly when a UI change was not checked by eye.
- If context passes about 60%, stop, commit, open the PR with what is done and report the rest as not closed.

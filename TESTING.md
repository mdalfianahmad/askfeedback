# Testing

How every session tests. Sessions read the sections their brief names. Session S0 builds the harness described here; later sessions extend it and never invent a second one.

## 1. The TDD protocol (every criterion, every session)

1. Print the criterion: `python3 scripts/prd_slice.py PRD.md US-027`.
2. Write the test. Its name starts with the criterion ID (`'US-027-AC3: three new questions go on top, newest highlighted'`), or the test has a `// @covers US-027-AC3` line (Rust: `/// @covers US-035-AC1` above the test fn). Include the edge cases the criterion implies: empty, boundary value, one over the boundary, repeat, concurrent, failure.
3. Run only that test. It must fail for the right reason (the behaviour is missing), not because of a typo or a missing import. Paste the one failing line into the session log.
4. Commit: `git commit -m "test(US-027): bubbles newest first"`.
5. Write the least code that makes it pass. Run the test green.
6. Commit: `git commit -m "feat(US-027): bubbles newest first"`.
7. Refactor if needed with the test green.

Evidence the gate checks: `git log --oneline main..HEAD` shows each story's `test(...)` commit before its `feat(...)` commit, and the session log holds one failing line per criterion.

A test that passed on its first run was never shown to fail. Break the code on purpose, watch it fail, restore it, and note that you did.

## 2. Layers, runners and commands

| Layer | What it proves | Runner | Where | Command |
|---|---|---|---|---|
| Unit, shared | formats, text rules, key rules, meta strings, schemas | Vitest | `packages/shared/test` | `npm run test:shared` |
| Unit, Rust | monitor choice, strategy runner, watcher, log redaction, credential commands (mock backend) | `cargo test` | `crates/display-logic`, `apps/desktop/src-tauri` | `npm run test:rust` |
| Entry-point and boundary, relay | every route as each principal, D1 constraints, queue, cron, config guard | Vitest + `@cloudflare/vitest-pool-workers` (real workerd and local D1, isolated storage per test file) | `apps/relay/test` | `npm run test:relay` |
| Component, desktop | screens and hooks with mocked Tauri IPC and a stub API | Vitest + Testing Library (jsdom) | `apps/desktop/src/**/*.test.tsx` | `npm run test:desktop` |
| Browser, phone | every phone state, keystroke rules, sizes, axe, network log, the target contract | Playwright (WebKit iPhone 13, Chromium Pixel 7) against the production audience build served by `wrangler dev` (fake driver, local D1) | `e2e/audience` | `npm run test:e2e:audience` |
| Browser, desktop UI | layout at sizes, focus order, axe, CSP, polling, banners | Playwright (WebKit, Chromium) against `vite preview` of the production desktop build, IPC mocked, real local relay | `e2e/desktop` | `npm run test:e2e:desktop` |
| Workflow and config | CI triggers, path filters, Tauri config values, versions | Vitest reading YAML/JSON/TOML | `tests/config` | `npm run test:config` |
| Manual | real displays, real phones, installers, Keychain, sleep | a person | `MANUAL-CHECKS.md` | — |

`npm run test:all` runs every automated layer once, serially, with quiet reporters. It is run once per session, just before the PR.

## 3. Principals and helpers

The relay has three kinds of caller. Boundary tests must use the constrained one.

| Principal | Helper | Used for |
|---|---|---|
| Phone (anonymous) | `phone(code)` — no Authorization header ever, sets `X-Device-Id` and a test client address | public routes |
| Host | `host(key)` — sends `Authorization: Bearer <key>` | host routes, happy paths |
| Wrong host | `host("ZZZZZZZZZZZZZZZZ")`, `host(rotatedOldKey)`, `rawFetch` with malformed headers | denial paths |

Rules:

- `seedAsOwner(db, fixture)` writes D1 directly. It may appear only in `beforeEach`/`beforeAll` setup, never in a test body.
- `expectDenied(res)` passes only for 401 or 429 with the error envelope. It throws on 404 (route missing) and on 500 (schema missing or crash), so a missing route or table can never read as "locked down".
- A refusal test asserts the refusal and the non-effect: snapshot the affected table with one fixed `SELECT … ORDER BY …` before and after, and compare.
- The arrange step must move something the assertion observes. Starting an already-open sitting does not prove Start works.
- Throwaway data: each relay test file gets fresh isolated storage; e2e runs reset local D1 with `npm run db:reset:local` first.

## 4. Fixed clock and fixtures

- The relay takes a `Clock` (`now(): number`) from its environment; tests inject a fake. Default test instant `2026-12-01T11:30:00Z` (1 Dec 2026, 7:30 pm SGT). Never `Date.now()` in relay code outside the real `Clock`.
- Desktop and phone tests use Vitest fake timers or Playwright `page.clock`.
- `fixtures/` holds the six Home items from board B1, the class `MN4K7Q`, the event `RT8W3H` with the five builder questions from board B5, and key `K7QM-4TX9-WR2D-8HNB`. Tests never invent different fixture names for the same thing.
- Fake Google: `GOOGLE_DRIVER=fake`. Inspect with `GET /__dev/sheets`; inject failures with `POST /__dev/sheets/faults {kind: "rate"|"transient"|"auth"|"not_found"|"tab_missing", untilMs}`. Both exist only when `ENVIRONMENT=development`.
- Real Google driver tests use a stub `fetch` that records requests and returns canned Google responses. No test calls Google.

## 5. Target-environment contract

The product runs inside other engines than the ones developers use. Green in Node and latest Chrome is not evidence for them.

| Target | Minimum | Stand-in in CI | API baseline for the scan |
|---|---|---|---|
| macOS host webview | macOS 12, WKWebView ≈ Safari 15.0 | Playwright WebKit | `safari >= 15.0` |
| Windows host webview | WebView2 Evergreen | Playwright Chromium | `edge >= 120` |
| iPhone | iOS 15.0 Safari | Playwright WebKit, iPhone 13 profile | `ios_saf >= 15.0` |
| Android | Chrome 109 | Playwright Chromium, Pixel 7 profile | `and_chr >= 109, chrome >= 109` |

What S0 builds:

- `browserslist` entries in `apps/desktop/package.json` and `apps/relay/audience/package.json`.
- `eslint-plugin-compat` on source, plus `scripts/api_scan.mjs`, which parses the built JS (with `acorn`) and fails on any API in `scripts/api-baseline.json` that the target lacks. The baseline starts with `crypto.randomUUID`, `structuredClone`, `Array.prototype.at`, `Object.hasOwn` for the phone, and `structuredClone` for the desktop.
- Proof it can fail: plant each banned API in a throwaway file, show the scan red naming it, remove it, show it green. Paste both outputs.
- Playwright projects for both engines, run against production builds, with the app's real Content Security Policy.

What every later session owes: before using a new dependency or browser/OS API, add it to the baseline or a contract test and show the contract red in the engine that lacks it (or show why no engine lacks it). The release check in US-084-AC4 is the real-device backstop.

Playwright WebKit is a recent WebKit, not Safari 15. The scan covers the gap for APIs; layout differences on iOS 15 are caught only by the manual phone check (US-064-AC8).

## 6. Desktop-specific notes

- Mock Tauri with `mockIPC` from `@tauri-apps/api/mocks`. Each Rust command has a JS wrapper in `apps/desktop/src/native/`; components never call `invoke` directly, so one mock file covers them.
- Rust commands are thin. Logic lives in `crates/display-logic` or a plain Rust module with a fake driver trait, so it runs under `cargo test` on Linux CI with no GUI.
- Credential store tests use the `keyring` crate's mock credential builder.
- Real windows, real monitors, real Keychain prompts and sleep are `[manual]`.
- Build sessions run on Linux in Claude Code cloud sessions. `cargo test` and `cargo build` of the desktop crate work there (the cloud setup script installs the WebKitGTK libraries); running the app does not. The owner checks real behaviour on a Test build (`.github/workflows/test-build.yml`), installed on the Mac by asking Claude in the desktop app.

## 7. Manual checks

- `MANUAL-CHECKS.md` lists every `[manual]` criterion with who checks it and when.
- Record a result as a row: `| US-035-AC6 | owner | macOS 15.1, LG TV over HDMI, separate Spaces on and off | PASS | 2026-12-12 |`. A FAIL row stays until a later PASS row is added.
- `python3 scripts/coverage_check.py PRD.md --release` fails while any manual criterion lacks a dated PASS row. Run it before the first public release.
- A session never writes a PASS row for a manual check. It may list manual checks it made possible.

## 8. Coverage checksum and the gate

- `python3 scripts/coverage_check.py PRD.md` lists uncovered automated criteria, orphaned IDs and manual status.
- In a session gate, an uncovered criterion inside the session's scope fails the gate. Uncovered criteria of later sessions are expected; name them and move on.
- The checksum proves an ID appears in a test. It does not prove the test asserts the criterion. That is gate item 4, which the reviewer re-checks.

## 9. Proving guards can fail

Each of these is shown red once, in the session that builds it, with the output pasted:

| Guard | Session | How to show it red |
|---|---|---|
| Harness runs and fails | S0 | break `formatTime` noon handling; the US-092-AC1 test fails |
| API scan | S0 | plant each banned API |
| Route auth enumeration | S2 | register a dummy route without auth; US-005-AC1 fails |
| `expectDenied` | S2 | point it at a missing route; it throws instead of passing |
| D1 constraints | S2 | drop the partial index in a scratch copy; US-091-AC3 fails |
| Idempotent writes | S4 | write rows with an append instead of fixed ranges; US-069-AC5 fails |
| Dev-surface gate | S4 | flip one condition; one of the four US-073-AC4 cases fails |
| CSP in Playwright | S0 | load an inline script; the run fails |

## 10. CI

PR and main pushes run the Linux jobs in section 2 (US-093). macOS and Windows builds run only when the owner starts the Test build (S1) or Release (S10) workflow. Docs-only changes run nothing. The coverage job prints the checksum but does not block; S10 adds the `--release` report.

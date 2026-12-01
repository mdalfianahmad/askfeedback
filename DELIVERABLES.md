# Deliverables manifest

What is in the repository before session S0, who made it, and who reads it.

## In the repository now

| File | Made by | Read by | When |
|---|---|---|---|
| `START-HERE.md` | prep | you | first, and after the project is done |
| `CLAUDE.md` | prep | every session, automatically | every turn |
| `PRD.md` (v0.3) | prep | sessions, only the slices their prompt names | start of each session |
| `TESTING.md` | prep | sessions, the sections their prompt names | start of each session |
| `NOTES.md` | prep (first entry) | each session reads the last entry and appends one | start and end of each session |
| `LEDGER.md` | prep (stub) | sessions add their row; you read it | each PR |
| `prompts/S0.md` … `prompts/S10.md` | prep | you | when you start each session |
| `SESSIONS.md` | prep | you | plan, reviews, merging, follow-ups, TV checks, QA, releasing |
| `SETUP.md` | prep | you | one-time setup, click by click |
| `CUTOVER.md` | prep | Claude in the desktop app (with you) | after S8 |
| `BUILDABILITY.md` | prep | you, once | the review behind PRD v0.2 and v0.3 |
| `MANUAL-CHECKS.md` | prep (checklist generated from the PRD) | you and the Windows volunteer | after S1, cutover, S10, QA |
| `DELIVERABLES.md` | prep | you, once | now |
| `design/boards/B00…B18-*.html`, `design/README.md` | copied from the signed-off canvas | sessions that build screens | when their prompt names a board |
| `keys/updater.pub` | made on your Mac on 1 Dec 2026 | S10 | updater setup |
| `scripts/coverage_check.py` | skill, adapted (`[manual]`, `--release`) | sessions, reviewer, you | every gate and before release |
| `scripts/prd_slice.py` | prep | sessions | every PRD read |
| `scripts/context_lint.py` | skill | you, if CLAUDE.md or PRD.md is edited | after edits |
| `scripts/cloud-setup.sh` | prep (also on your Desktop) | the claude.ai/code environment | before each new cloud session (cached about a week) |
| `scripts/relay-deploy.sh` | prep | Claude in the desktop app | cutover and later relay deploys |
| `scripts/reset_key.py` | prep | Claude in the desktop app | only if the workspace key is lost |
| `.claude/settings.json` | prep | Claude Code, automatically | every session (allows safe commands; blocks deploys, secrets, `--remote`, tags, workflow runs, releases) |
| `.gitignore` | prep | git | always |

Checks run on this package:

- PRD: 93 stories, 409 criteria (22 `[manual]`), IDs unique with no gaps, story index matches the stories, headings and structure per the prd-writer checklist.
- Every criterion is assigned to exactly one session (S0–S10).
- Every `prd_slice.py` command in every prompt resolves.
- `coverage_check.py` reports uncovered, orphaned and manual criteria correctly, and `--release` fails while manual checks lack a dated PASS row (tested on throwaway fixtures).
- `reset_key.py`: the printed hash equals SHA-256 of the key's normalised form.
- `cloud-setup.sh` and `relay-deploy.sh` pass a shell syntax check. `cloud-setup.sh` has not yet run in a cloud environment; START-HERE step 3 is that check.
- `CLAUDE.md`: about 900 tokens, no lint flags.

## Already set up outside the repository (1 Dec 2026)

| Item | Where |
|---|---|
| Public repository `mdalfianahmad/askfeedback` | GitHub |
| Updater private key | `~/.tauri/askfeedback.key` on your Mac (back it up to your password manager) |
| Updater key password | your Mac's Keychain, "Ask & Feedback updater key password" |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | GitHub repository secrets |
| `askfeedback-cloud-setup.sh` | your Desktop |

## Still to be supplied by you

| Item | When | Where explained |
|---|---|---|
| GitHub connected at claude.ai/code; the `askfeedback` cloud environment | before S0 | START-HERE steps 1–2 |
| An HDMI TV or projector and cable | after S1 | SESSIONS.md section 8 |
| Google client ID, client secret, refresh token | before the cutover | SETUP.md part D |
| Cloudflare account and workers.dev name | before the cutover | SETUP.md part E |
| A Windows 10/11 PC and a volunteer | before the first release is shared | MANUAL-CHECKS.md |
| The oldest iPhone and Android phone you can borrow | QA pass | SESSIONS.md section 9 |

## Made later by sessions

`packages/`, `apps/`, `crates/`, `e2e/`, `tests/`, `fixtures/`, `.github/workflows/ci.yml`, `.dev.vars.example`, `.env.example`, `scripts/api_scan.mjs`, `scripts/api-baseline.json` (S0); `.github/workflows/test-build.yml` (S1); `apps/relay/migrations/0001_init.sql` (S2); `.github/workflows/release.yml`, `INSTALL.md` (S10).

# Cutover: from the build setup to the real thing

Builds run against a local database and a fake Google. This checklist puts the relay on Cloudflare with real Google. **Claude in the Claude desktop app runs it on the owner's Mac with Desktop Commander.** Steps marked OWNER are done by the owner in a browser; Claude stops and asks for them.

Before starting: S8 is merged (the app needs its Connect and class screens for steps 12–13), the owner has finished SETUP.md part D (Google values in their password manager) and E1–E2 (Cloudflare account, workers.dev name).

Rules for Claude while running this:
- Give the owner one action at a time, in plain words, and wait.
- Never ask for, print, read or paste a Google value or any secret. Secrets go from the owner's password manager into Cloudflare's dashboard, or are generated and piped directly without display.
- Explain each command in one sentence before running it. Stop at the first unexpected output and report it.

| # | Who | Step | Check |
|---|---|---|---|
| 1 | Claude | If `~/Projects/askfeedback` is missing: `gh repo clone mdalfianahmad/askfeedback ~/Projects/askfeedback`. Otherwise `git -C ~/Projects/askfeedback switch main && git -C ~/Projects/askfeedback pull`. | `git log -1` shows the latest merge |
| 2 | Claude + OWNER | In `apps/relay`: `npx wrangler login`. A browser page opens; the owner presses **Allow**. | `npx wrangler whoami` shows the owner's account |
| 3 | Claude | `npx wrangler d1 create askfeedback --location=apac` | output contains a `database_id` |
| 4 | Claude | On a new branch `cutover-config`: put that ID into `apps/relay/wrangler.jsonc` (`database_id`) and set the production `PUBLIC_BASE_URL` to `https://askfeedback.<workers.dev name>.workers.dev`. Change nothing else. Commit, push, `gh pr create`. | PR open with a two-line diff |
| 5 | OWNER | Merge the PR on GitHub. | — |
| 6 | Claude | `git switch main && git pull`, then `bash scripts/relay-deploy.sh` (installs, builds, applies migrations to the Cloudflare database, deploys). Answer `y` if Wrangler asks to apply migrations. | output ends with the `workers.dev` address |
| 7 | Claude | From `apps/relay`: `openssl rand -hex 32 \| npx wrangler secret put RATE_SALT`. The value is never displayed and never needs backing up. | success line naming `RATE_SALT` |
| 8 | OWNER | SETUP.md part E4: add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` as Secrets in the Cloudflare dashboard, then deploy. | owner says done |
| 9 | Claude | `gh variable set VITE_RELAY_URL -R mdalfianahmad/askfeedback -b https://askfeedback.<name>.workers.dev` | `gh variable list` shows it |
| 10 | Claude | `curl -s -o /dev/null -w "%{http_code}" https://askfeedback.<name>.workers.dev/api/status` returns `401`; `/c/AAAAAA` returns the phone app page. | both as stated |
| 11 | Claude | Start the Test build (`gh workflow run test-build.yml -R mdalfianahmad/askfeedback`), wait for it (`gh run watch`), download the macOS artifact with `gh run download`, copy the app to `/Applications`, open it. | the app opens on the Connect screen |
| 12 | OWNER | In the app: **Start a new workspace**, copy the key into the password manager, tick, Start. | Home opens |
| 13 | OWNER | Create a test class, Start session, scan the QR with a phone, send one question. | the bubble appears; the "Ask & Feedback" folder in the NGO's Drive has a spreadsheet with a dated tab and the row |
| 14 | Claude | Add a NOTES.md entry "Cutover done <date>, relay at <address>" on a branch and open a PR for the owner to merge. | PR open |

Never at cutover:
- `ENVIRONMENT=production` with `GOOGLE_DRIVER=fake`. The relay refuses to serve (US-088), which is the point.
- A Google refresh token made while the Google app was still in Testing. It dies after 7 days. Make it after publishing (SETUP.md D6 before D8).

Later redeploys (after merging relay or phone-page changes): the owner asks "Deploy the Ask & Feedback relay with scripts/relay-deploy.sh"; Claude runs steps 1 and 6 only.

Installing a Test build at any other time (after S1, S6, S10): Claude runs step 1 and step 11 only.

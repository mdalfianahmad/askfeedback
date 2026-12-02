# Setup guide

Every one-time setup step, click by click. You never type terminal commands for this project: work on your Mac is done by Claude in the Claude desktop app, using Desktop Commander, when you ask it in plain words. START-HERE.md gives the order; this file gives the detail.

Labels on Google, Cloudflare, GitHub, claude.ai and macOS screens change often. Every label here is **unverified** until you have seen it yourself. If a label differs, look for the closest match; the order of steps stays the same.

## When to do each part

| Part | What | Who | When |
|---|---|---|---|
| A | Already done on 1 Dec 2026 | Claude | done |
| B | Connect GitHub to Claude Code on the web | you, browser | before S0 |
| C | Create the cloud environment | you, browser | before S0 |
| D | Google OAuth for the NGO Gmail account | you, browser | before the cutover (any time; about an hour) |
| E | Cloudflare account, then the cutover | you (browser) and Claude (your Mac) | after S8 |
| F | Reconnect Google | you, browser | only when the app says so |
| G | Buying a domain | you, browser, and Claude | optional, before printing QR codes |
| H | Lost workspace key | Claude | only if nobody has the key |
| I | Installing the app on a Mac or Windows PC | you or the host | after the first release |
| J | Troubleshooting | — | reference |

Keep a password manager open (Apple Passwords, Bitwarden, 1Password). Secrets go there, never into a chat, a document or a commit.

## Part A · Already done (by Claude, on your Mac, 1 Dec 2026)

- Checked your Mac: macOS 27, Apple Silicon, with git, the GitHub command line tool (signed in as `mdalfianahmad`), Node, Rust and Python already installed.
- Created the public repository `mdalfianahmad/askfeedback` and pushed this package to it.
- Made the app's update signing key pair at `~/.tauri/askfeedback.key` with a random password, saved the password in your Mac's Keychain ("Ask & Feedback updater key password"), and stored both as GitHub repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The public key is committed as `keys/updater.pub`.
- Saved `askfeedback-cloud-setup.sh` to your Desktop (the same file as `scripts/cloud-setup.sh`).

Your one task from this part: back up `~/.tauri/askfeedback.key` into your password manager (START-HERE.md explains how).

## Part B · Connect GitHub to Claude Code on the web

1. Open https://claude.ai/code. Sign in with your Claude account (Claude Code on the web needs a Pro plan or higher).
2. Follow the onboarding prompt to connect GitHub. On GitHub's page choose **Only select repositories**, pick `askfeedback`, press **Install**.
- You should see: `mdalfianahmad/askfeedback` in the repository picker.
- If not: on github.com go to Settings › Applications › Installed GitHub Apps › Claude › Configure, and add `askfeedback`.

## Part C · The cloud environment

A cloud environment is the saved setup for every build session's machine: what it may download and what it installs first.

1. At claude.ai/code, open the environment selector under the message box, then **Add environment**.
2. Name: `askfeedback`.
3. **Network access**: **Limited**, **Allow package managers** ticked, and in **Allowed domains**:
   ```
   cdn.playwright.dev
   playwright.download.prss.microsoft.com
   ```
   These are where Playwright downloads its test browsers. They are not on the default list.
4. **Setup script**: **Choose file**, then `askfeedback-cloud-setup.sh` on your Desktop. It installs the Linux libraries Tauri needs and the Playwright browsers. The first session takes a few extra minutes while it runs; later sessions reuse the result for about a week.
5. **Add environment**.

Every build session must use this environment. When you start a session, check the environment selector says `askfeedback`.

## Part D · Google: OAuth for the NGO Gmail account

What you are making: a small "app" registration in Google that lets the relay create and edit spreadsheets in the NGO's Drive, and only the spreadsheets it creates. You end with three values: a client ID, a client secret and a refresh token. All three go into your password manager.

Use a separate Chrome profile signed in only to the NGO Gmail account (Chrome menu › Profiles › Add), so no step happens under your personal account by mistake.

### D1 · Open Google Cloud as the NGO account

Open `https://console.cloud.google.com` in the NGO profile.
- You should see: a welcome box asking for your country and to accept the terms. Choose **Singapore**, tick the agreement, continue. Then the Google Cloud console.
- If it asks you to start a free trial or add billing: close that. These APIs do not need billing.

### D2 · Create a project

Top bar › project picker (it may say **Select a project**) › **New project**. Name `ask-feedback`. Location: **No organization**. **Create**.
- You should see: a notification that the project was created. Open the project picker again and select `ask-feedback`. The top bar now shows it.

### D3 · Turn on the two APIs

In the search bar at the top type `Google Sheets API`, open the result, press **Enable**.
- You should see: a page for the API with **Manage** or "API enabled".

Do the same for `Google Drive API`.

### D4 · Set up the consent screen (Google Auth Platform)

Search for `Google Auth Platform` (older name: OAuth consent screen) and open it. Press **Get started**.
1. App information: App name `Ask & Feedback relay`; User support email: the NGO Gmail address. **Next**.
2. Audience: **External** (a Gmail account cannot choose Internal). **Next**.
3. Contact information: the NGO Gmail address. **Next**.
4. Finish: tick the agreement to the Google API Services User Data Policy. **Continue**, then **Create**.
- You should see: the Google Auth Platform overview with a left menu (Overview, Branding, Audience, Clients, Data Access).

### D5 · Allow only the narrow Drive scope

Left menu › **Data Access** › **Add or remove scopes**. In the filter box type `drive.file`. Tick the row `…/auth/drive.file` ("See, edit, create and delete only the specific Google Drive files you use with this app"). **Update**, then **Save**.
- You should see: that scope listed under "Your non-sensitive scopes". Nothing under sensitive or restricted.

### D6 · Publish the app (do this before D8)

Left menu › **Audience**. Publishing status shows **Testing**. Press **Publish app** and confirm.
- You should see: Publishing status **In production**.
- Why: while in Testing, Google's refresh tokens die after 7 days. Because the only scope is non-sensitive, publishing needs no Google review.

### D7 · Create the OAuth client

Left menu › **Clients** › **Create client**.
1. Application type: **Web application**. Name: `relay`.
2. Authorized redirect URIs › **Add URI** › `https://developers.google.com/oauthplayground`
3. **Create**.
- You should see: a box with the **Client ID** and **Client secret**. Copy both into your password manager now, labelled `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The secret may not be shown again.

### D8 · Get the refresh token with the OAuth Playground

1. Open `https://developers.google.com/oauthplayground` in the NGO profile.
2. Click the gear icon at the top right. Tick **Use your own OAuth credentials**. Paste the client ID and client secret. Leave OAuth flow **Server-side** and Access type **Offline**. Close the panel.
3. On the left, at the bottom of Step 1, in **Input your own scopes**, paste `https://www.googleapis.com/auth/drive.file` and press **Authorize APIs**.
4. Choose the NGO Gmail account. If you see "Google hasn't verified this app", choose **Advanced**, then **Go to Ask & Feedback relay (unsafe)**. This is your own app on your own account. Then **Continue** or **Allow**.
5. You are back on the Playground at Step 2 with an authorization code filled in. Press **Exchange authorization code for tokens**.
- You should see: a **Refresh token** field filled in. Copy it into your password manager as `GOOGLE_REFRESH_TOKEN`.

### D9 · Check it works

Still in the Playground, Step 3: Request URI `https://www.googleapis.com/drive/v3/files`, method **GET**, **Send the request**.
- You should see: `HTTP/1.1 200` and `"files": []` on the right. Empty is correct: with `drive.file` the app sees only files it created, and it has created none yet.

Keep the Playground redirect URI in the client; Google requires at least one. Nobody can use it without your client secret.

## Part E · Cloudflare and the cutover

The relay runs on Cloudflare's free plan. You make the account and paste three Google values; Claude does the rest on your Mac with Desktop Commander, following CUTOVER.md.

### E1 · Account (you, browser)

Sign up at https://dash.cloudflare.com/sign-up with an email the NGO controls, and verify the email.

### E2 · Choose the workers.dev name (you, browser; this goes into every QR code)

In the Cloudflare dashboard open **Workers & Pages** (possibly under **Compute**). The first time, it asks you to choose a `workers.dev` subdomain. Choose a neutral, permanent name, for example `ngo-askfeedback`. The relay's address becomes `https://askfeedback.<that name>.workers.dev`. Changing it later breaks printed QR codes.

### E3 · The cutover (Claude, on your Mac)

In the Claude desktop app, in a chat with your Mac connected, write:

> Do the Ask & Feedback cutover in CUTOVER.md using Desktop Commander. My workers.dev name is `<the name from E2>`.

Claude will:
- sign Wrangler (Cloudflare's tool) in to your account. A browser page opens; press **Allow**.
- create the database in Asia-Pacific, put its ID and the relay address into the project, and open a pull request. Merge it on GitHub when Claude asks.
- deploy the relay and set a random rate-limit salt as a secret without displaying it.
- ask you to paste the three Google values (E4).
- set the GitHub variable `VITE_RELAY_URL` and check the relay answers.

### E4 · Paste the Google values into Cloudflare (you, browser)

When Claude asks: Cloudflare dashboard › **Workers & Pages** › `askfeedback` › **Settings** › **Variables and Secrets** › **Add**. For each of these, choose type **Secret**, enter the name exactly, and paste the value from your password manager:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from D7 |
| `GOOGLE_CLIENT_SECRET` | from D7 |
| `GOOGLE_REFRESH_TOKEN` | from D8 |

Then **Deploy** (or **Save and deploy**). Tell Claude you are done; it checks that Google writes work.

## Part F · Reconnect Google (only when the app says "Google access has stopped working")

1. Redo D8 to get a new refresh token (same client ID and secret).
2. Cloudflare dashboard › Workers & Pages › `askfeedback` › Settings › Variables and Secrets › `GOOGLE_REFRESH_TOKEN` › edit, paste the new token, deploy.
3. Within about 10 minutes the banner clears and waiting answers are written.

If the banner is still there after 10 minutes, see Google's exact answer: Cloudflare › Storage & Databases › D1 › `askfeedback` › **Console**, run `SELECT state, last_error, datetime(last_probe_at/1000,'unixepoch') AS probed FROM google_state;` (tokens are never stored in `last_error`). The relay re-tests Google every 10 minutes, at the `probed` time.
- `unauthorized_client`: the token was made for a different client than `GOOGLE_CLIENT_ID`. Usually the Playground's gear box was ticked after authorising, or not at all; the Playground test still passes with such a token. Open the Playground in a fresh tab, tick **Use your own OAuth credentials** with the same client ID and secret as in Cloudflare *before* Authorize APIs, and redo steps 1–2.
- `invalid_client`: `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` in Cloudflare is wrong; see below.
- `invalid_grant`: the token was pasted wrong (spaces, quotes, a line break) or revoked; redo steps 1–2.

If D8 fails with an "invalid client" error, the client secret was reset or deleted: in Google Cloud › Google Auth Platform › Clients, add a new secret, put it in `GOOGLE_CLIENT_SECRET` the same way, then redo steps 1–2.

If the NGO ever moves to Google Workspace and an admin blocks the app, send the admin this:

> Please allow the OAuth client `<GOOGLE_CLIENT_ID>` (app name "Ask & Feedback relay") in Admin console › Security › Access and data control › API controls › Manage third-party app access, as Trusted. It uses only the `drive.file` scope: it can open only spreadsheets it created itself.

Fallback if the NGO account cannot be used at all: create a Gmail account for the NGO (for example `ngo.askfeedback@gmail.com`) with the NGO's main account as its recovery email, redo part D with it, update the three Cloudflare secrets, then in that account's Drive share the "Ask & Feedback" folder with the NGO's main account as Editor. Answers keep queuing on the relay until the new values are in; none are lost.

## Part G · Buying a domain (optional)

Today's QR codes point at `workers.dev`. Printed codes keep working as long as the relay stays on this Cloudflare account. A domain you own lets you move hosting later without reprinting.

1. Cloudflare dashboard › **Domain Registration** › register a domain (about USD 10–15 a year).
2. Workers & Pages › `askfeedback` › Settings › **Domains & Routes** › add a custom domain such as `ask.<your domain>`.
3. Ask Claude in the desktop app: "Set the Ask & Feedback production PUBLIC_BASE_URL to `https://ask.<your domain>`, open a PR, and after I merge it deploy the relay with scripts/relay-deploy.sh."
4. Old workers.dev QR codes keep working; new ones use the domain.

## Part H · Lost workspace key (only if nobody has it)

Ask Claude in the desktop app:

> Reset the Ask & Feedback workspace key: run `python3 scripts/reset_key.py --clipboard` in my clone, then run the wrangler command it prints from `apps/relay`.

The new key goes to your clipboard and is shown masked, so it does not appear in the chat. Paste it into your password manager straight away. Then on each laptop: Settings › Disconnect this computer, and connect with the new key.

## Part I · Installing the app (after the first release; every label unverified until checked)

S10 writes INSTALL.md with the checked version of these steps. Until then:

**Mac**
1. From the GitHub release, download the file ending `.dmg`. Open it and drag **Ask & Feedback** to Applications.
2. Open the app. macOS blocks it because it is not notarised. Press **Done**.
3. System Settings › **Privacy & Security** › scroll to **Security**: a line says the app was blocked. Press **Open Anyway**, enter your Mac password, then **Open**.
4. If macOS says the app "is damaged": the build was not signed at all, which S10 is meant to prevent. Report it rather than working around it.

**Windows**
1. Download the file ending `-setup.exe`.
2. SmartScreen shows "Windows protected your PC". Press **More info**, then **Run anyway**.
3. The installer runs without asking for admin rights.

## Part J · Troubleshooting

| You see | Meaning | Do |
|---|---|---|
| A cloud session says "Host not allowed" | The environment's allowed domains miss a site | Add the host it names in part C step 3, start a new session |
| A cloud session cannot push or open a PR | The Claude GitHub App is not installed on `askfeedback` | Part B, "If not" |
| The first session in a new environment is slow | The setup script is running | Normal; later sessions reuse it for about a week |
| A PR shows red checks | CI found a problem | Paste the PR link into a new session with the follow-up brief in SESSIONS.md section 7 |
| The app says "Can't reach the server" | The relay is down or not deployed yet | Open `https://askfeedback.<your name>.workers.dev/c/AAAAAA` on your phone; if that fails too, ask Claude to redeploy the relay |
| macOS asks for your password when the app starts after an update | macOS checking the saved key | Enter it and choose **Always Allow** |
| Claude in the desktop app cannot reach your Mac | The Mac is asleep or the Claude desktop app is closed | Wake the Mac, open the Claude desktop app, ask again |

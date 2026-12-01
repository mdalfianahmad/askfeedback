# Start here

Everything for this project runs in the cloud: Claude Code builds the app in cloud sessions at claude.ai/code, and GitHub builds the Mac and Windows installers. You click, paste and check. Whenever something has to happen on your Mac, you ask Claude in the **Claude desktop app** (a normal chat with your Mac connected), and it does it with Desktop Commander.

## Already done for you (1 Dec 2026)

- Public repository created: https://github.com/mdalfianahmad/askfeedback, with this whole package in it.
- Update signing key made on your Mac. The private key is at `~/.tauri/askfeedback.key`; its password is in your Mac's Keychain as "Ask & Feedback updater key password". Both are stored as GitHub secrets. The public key is in `keys/updater.pub`. Nobody, including Claude, has seen the private key or password.
- The cloud setup script is on your Desktop as `askfeedback-cloud-setup.sh`.

**One thing to do now (1 minute):** back up the private key. In Finder press Cmd+Shift+G, type `~/.tauri`, press Enter, and add `askfeedback.key` to your password manager as an attachment. If this file is lost, installed copies of the app can never update again.

## Step 1 · Connect GitHub to Claude Code on the web (once, 3 minutes)

1. Open https://claude.ai/code and sign in.
2. Follow the prompt to connect GitHub. When GitHub asks where to install the Claude app, choose **Only select repositories**, then `askfeedback`, then **Install**.
- You should see: `mdalfianahmad/askfeedback` in the repository picker on claude.ai/code.

## Step 2 · Create the cloud environment (once, 3 minutes)

On claude.ai/code, open the environment selector under the message box, then **Add environment**.

1. Name: `askfeedback`.
2. **Network access**: **Limited**, with **Allow package managers** ticked. In **Allowed domains** put these two lines:
   ```
   cdn.playwright.dev
   playwright.download.prss.microsoft.com
   ```
3. **Setup script**: **Choose file**, then pick `askfeedback-cloud-setup.sh` on your Desktop.
4. Leave Environment variables empty. Press **Add environment**.

## Step 3 · Your first prompt: check the environment (2–8 minutes)

Start a new session: repository `askfeedback`, environment `askfeedback`. The first start runs the setup script, so it is slower. Paste:

> Check this cloud environment for the Ask & Feedback build. Report the versions of node, npm, rustc and cargo; confirm `pkg-config --exists webkit2gtk-4.1` succeeds; run `npx playwright install webkit chromium` and report the result. Do not change any file.

- You should see: four version numbers, the WebKitGTK check passing and Playwright browsers installed.
- If it says "Host not allowed": step 2's allowed domains are missing or misspelled. Fix them and start a new session.

Archive that session afterwards (hover it in the sidebar, **⋯**, **Archive**).

## Step 4 · The first build session, S0

1. Open https://github.com/mdalfianahmad/askfeedback/blob/main/prompts/S0.md.
2. Start a new session at claude.ai/code: repository `askfeedback`, environment `askfeedback`.
3. First message: `/model opus`
4. Second message: copy everything between the `~~~text` and `~~~` lines of S0.md (not those lines themselves) and paste it.
5. It shows a plan and waits. If the plan matches the prompt, reply `OK`.
6. When it finishes, read the last line: `VERDICT: 20/20 … PR opened` means done. `NOT DONE` means see SESSIONS.md section 7.

## Step 5 · Every session after that (S1 to S10)

Same as step 4 with the next prompt file. The model is named at the top of each file. Between sessions:

1. **Review** in a new session with `/model opus` and the review prompt in SESSIONS.md section 5.
2. **Merge** on GitHub: open the PR, **Merge pull request**, **Confirm merge**.
3. Do the "After it merges" line in the prompt file, if there is one.

### The few points where you are needed

| When | What you do | What you ask Claude in the desktop app |
|---|---|---|
| After S1 | Plug a TV or projector into your Mac and do the checks in SESSIONS.md section 8 | "Run the Ask & Feedback Test build on GitHub and install it on my Mac." |
| After S8 (any time before the QA pass) | Google setup in your browser (SETUP.md part D, about an hour). Make a Cloudflare account and choose its workers.dev name (part E) | "Do the Ask & Feedback cutover in CUTOVER.md using Desktop Commander." It will tell you when to click Allow and when to paste the three Google values into Cloudflare. At the end you open the app, start the workspace, and check Keychain Access for `org.askfeedback.desktop`. |
| After S10 | Test build and first release | "Run the Ask & Feedback Test build, install it, then run the Release workflow for version 0.1.0." |
| QA pass | Use the real app, write one punch list | "Turn this punch list into fix-session prompts like prompts/S8.md." (SESSIONS.md section 9) |

## After the project is done

### Before you share the app

1. Ask Claude in the desktop app: "Run the Ask & Feedback release check: `python3 scripts/coverage_check.py PRD.md --release` on a fresh clone." Every manual check needs a dated PASS row in MANUAL-CHECKS.md. The Windows rows need a Windows PC and a volunteer.
2. On GitHub, open **Releases**, open the draft, check the files are there (`.dmg`, `-setup.exe`, `.app.tar.gz`, `.sig` files, `latest.json`) and press **Publish release**.

### Giving it to hosts

- Send each host the release link and INSTALL.md. Send the workspace key separately and privately (not in a group chat).
- Hosts install it, choose **I have a key**, paste the key. That is all.
- Share the "Ask & Feedback" folder in Google Drive with whoever should read the spreadsheets. The app does not manage sharing.

### Running it

- Hosts just use it. Each class or event has its own spreadsheet; each session is a new tab.
- Before printing a QR code on paper, consider buying a domain (SETUP.md part G). On-screen QR codes always work.

### Looking after it

| Situation | What to do |
|---|---|
| A new version | Start a session with your change, merge it, then ask Claude: "Bump Ask & Feedback to version 0.2.0 and run the Release workflow." Installed apps offer the update by themselves. |
| A change to the relay or phone pages was merged | Ask Claude: "Deploy the Ask & Feedback relay with scripts/relay-deploy.sh." |
| The app shows "Google access has stopped working" | SETUP.md part F (about 15 minutes, all in the browser). |
| A volunteer with the key leaves | In the app: Settings › Rotate key. Give the new key to the remaining hosts. |
| Nobody has the key any more | Ask Claude: "Reset the Ask & Feedback workspace key with scripts/reset_key.py --clipboard." (SETUP.md part H) |
| Cloudflare says the daily free limit was reached | It resets at 8 am Singapore time. If it keeps happening, the paid Workers plan (USD 5 a month) removes the limit. |

### Keep these safe (password manager)

- The workspace key.
- The Google client ID, client secret and refresh token.
- The updater private key file (`askfeedback.key`). Its password is already in your Mac's Keychain.
- Your Cloudflare and GitHub logins.

## Where things are explained

- SESSIONS.md: the session plan, reviews, merging, failed sessions, TV checks, QA, releasing.
- SETUP.md: every one-time setup step, click by click.
- CUTOVER.md: switching from the test setup to real Google and Cloudflare (Claude does most of it).
- PRD.md: what the app does. TESTING.md: how it is tested. Sessions read these; you don't need to.

# Ask & Feedback — Product Requirements Document

## 1. Product overview

### Document information

- Version 0.3, 1 Dec 2026. v0.2: amended after the buildability review in BUILDABILITY.md. v0.3: build sessions run in Claude Code cloud sessions; desktop builds for manual checks come from a Test build workflow (US-093-AC6, US-080-AC5).
- Owner: Alfian. Status: ready for build session S0.
- Design source: the signed-off canvas, 19 boards, copied into `design/boards/`. Board numbers below (B0–B18) refer to it.

### Product summary

This tool lets a host collect questions and feedback from a live audience without anyone logging in. The host runs a desktop app on macOS or Windows. Each class and each event has one permanent QR code. Audience members scan it with a phone and land on a web page. In a class they send short questions that appear on the host's screen as bubbles. At an event they fill in a feedback form the host built, and the host sees only a live respondent count. Every question and every answer is also written to a Google Sheet, one spreadsheet per class or event, one new tab per sitting.

All data lives online. A small relay service on Cloudflare holds the state, serves the phone pages, accepts submissions and is the only thing that talks to Google. The desktop app is a window onto the relay. A laptop joins a workspace with a 16-character workspace key; there are no accounts.

Calibration, stated plainly:

- "Live" means the host screen updates within about 3 seconds of a phone's submit on a normal connection (polling every 2 seconds). It is not instant push.
- "No answer is lost" holds from the moment the relay confirms receipt to the phone. Before that, the phone keeps the text on screen and in the browser tab so the person can resend. After it, the relay keeps the answer until Google accepts it, however long Google is down. If the phone never reaches the relay (no signal and the person closes the tab), the answer is lost.
- "Anonymous" means no name or account is collected and the host never sees who sent what. The relay keeps a salted hash of the sender's network address for 24 hours to enforce rate limits. Cloudflare and Google see normal network traffic.
- The workspace key is a shared password. Anyone holding it can see and change everything in the workspace except the Google credentials. It is not per-person access control.
- The QR code is permanent only while the relay keeps its address. Without an owned domain (the current choice), moving off this Cloudflare account breaks every printed QR. See 8.2.6.

### Story index

Sessions: read Shared contracts (8.3) and your own area in section 10. Do not read the whole file.

| ID | Title | Area (section 10) |
|---|---|---|
| US-001 | Start a new workspace | A Workspace and key |
| US-002 | Join a workspace with a key | A |
| US-003 | Key input checked while typing | A |
| US-004 | Key stored in the OS credential store | A |
| US-005 | Relay rejects host calls without a valid key | A |
| US-006 | Wrong-key attempts are rate limited | A |
| US-007 | Settings: show and copy the key | A |
| US-008 | Settings: rotate the key | A |
| US-009 | A rotated key disconnects other laptops cleanly | A |
| US-010 | Settings: disconnect this computer | A |
| US-011 | A second workspace cannot be created | A |
| US-012 | Home lists classes and events with status | B Home and items |
| US-013 | Create a class or event | B |
| US-014 | Item names are validated | B |
| US-015 | Rename a class or event | B |
| US-016 | Archive and unarchive | B |
| US-017 | Delete a class or event | B |
| US-018 | Open an item from Home | B |
| US-019 | Home stays current across laptops | B |
| US-020 | Start a class session | C Session control |
| US-021 | Start an event session | C |
| US-022 | Stop a session | C |
| US-023 | Two laptops press Start or Stop together | C |
| US-024 | Sessions stop themselves after 12 hours | C |
| US-025 | Each sitting gets a dated tab name | C |
| US-026 | Laptop sleeps or app closes mid-session | C |
| US-027 | Question bubbles, newest first | D Class host |
| US-028 | Questions-this-sitting counter | D |
| US-029 | Fresh screen per sitting, stopped banner | D |
| US-030 | Hide a bubble | D |
| US-031 | Open spreadsheet | D |
| US-032 | Class screen layout at real sizes | D |
| US-033 | Show QR code window | E QR display |
| US-034 | QR content is permanent | E |
| US-035 | Fullscreen QR on the extended display | E |
| US-036 | Fullscreen with no extended display | E |
| US-037 | Exit fullscreen | E |
| US-038 | Display unplugged or changed while fullscreen | E |
| US-039 | Keep the display awake during a session | E |
| US-040 | Edit form title and description | F Event builder |
| US-041 | Add, edit, delete and duplicate questions | F |
| US-042 | Reorder questions | F |
| US-043 | Question types and options | F |
| US-044 | Required toggle | F |
| US-045 | Autosave and edit conflicts | F |
| US-046 | Questions locked while open | F |
| US-047 | Questions persist between sittings | F |
| US-048 | Respondent count with +N badge | G Event live |
| US-049 | Latest response time, answers hidden | G |
| US-050 | Event live stopped state and navigation | G |
| US-051 | Phone: ask a question | H Phone class |
| US-052 | Phone: 300-character limit while typing | H |
| US-053 | Phone: question sent | H |
| US-054 | Phone: class not open | H |
| US-055 | Phone: send failed, text kept | H |
| US-056 | Phone: feedback form | I Phone event |
| US-057 | Phone: required answers | I |
| US-058 | Phone: thank you | I |
| US-059 | Phone: event not open | I |
| US-060 | Phone: submit failed, answers kept | I |
| US-061 | Phone: form changed since loaded | I |
| US-062 | Phone: can't reach the server | J Phone shared |
| US-063 | Phone: QR link invalid | J |
| US-064 | Phone pages on real phones and sizes | J |
| US-065 | One spreadsheet per item | K Google Sheets |
| US-066 | New tab with header at Start | K |
| US-067 | Class rows | K |
| US-068 | Event rows | K |
| US-069 | Queue and retry so no answer is lost | K |
| US-070 | Google access stops working | K |
| US-071 | Tab or spreadsheet changed by hand | K |
| US-072 | Rename follows to the spreadsheet | K |
| US-073 | Fake Google driver for the build | K |
| US-074 | Server-side input validation | L Abuse protection |
| US-075 | Rate limits on public endpoints | L |
| US-076 | Audience text is never run as a formula or markup | L |
| US-077 | Host: relay unreachable | M Host degraded states |
| US-078 | Host: Google writes failing | M |
| US-079 | Host: launch while offline | M |
| US-080 | Install on macOS without a certificate | N Platform |
| US-081 | Install on Windows without a certificate | N |
| US-082 | App updates keep the connection | N |
| US-083 | Uninstall | N |
| US-084 | Desktop runtime contract | N |
| US-085 | Phone runtime contract | N |
| US-086 | Main window sizes | N |
| US-087 | Quit, relaunch and no autostart | N |
| US-088 | Relay refuses a dangerous configuration | N |
| US-089 | Old submissions are purged | N |
| US-090 | Google token kept alive | N |
| US-091 | Relay schema and data foundation | N |
| US-092 | Shared formatters and validators | N |
| US-093 | CI pipeline | N |

## 2. Goals

### Business goals

- Replace paper and ad-hoc forms for the NGO's classes and events with one reusable tool that costs at most USD 15 a year to run (USD 0 at the current choice of no domain).
- Keep every question and answer in Google Sheets owned by the NGO's Google account, so the data outlives the tool.
- Let any volunteer laptop run any class or event on any day with no account setup beyond pasting a key.

### User goals

- Host: start collecting in two clicks (open item, Start session), show the QR on the projector in one more, and see questions arrive without touching anything.
- Audience: scan, type, send, done, in under 30 seconds, with no app install and no sign-in.
- Owner: trust that a bad Wi-Fi moment, a sleeping laptop or a Google hiccup never silently loses an answer.

### Non-goals

- No AI grouping or summarising of questions.
- No logins, user accounts, roles or per-person permissions. The key is shared.
- No answer viewing inside the app for events. Answers live in the sheet.
- No management of Google sharing or permissions. The owner manages them in Google Drive.
- No moderation queue before questions appear. Hiding is after the fact (US-030).
- No defence against someone who holds the workspace key, or against a determined distributed spam attack (see 8.11).
- No mobile host app, no Linux host app, no audience app install.
- No paid code signing in v1. No Mac App Store or Microsoft Store distribution.
- No autostart at login.
- No more than one workspace per relay deployment.

## 3. User personas

### Key user types

- Host: runs a class or event from a laptop. Not technical. Often alone at the front of a room with a projector.
- Co-host: a second laptop on the same workspace, for example a volunteer at the back.
- Audience member: anyone in the room with a phone. Under 40 at once.
- Owner and maintainer: Alfian. Sets up Google, Cloudflare and GitHub, builds with Claude Code, publishes releases.

### Basic persona details

- Hosts use macOS 12 or later or Windows 10/11, often on venue Wi-Fi, sometimes with a projector as an extended display.
- Audience members use iPhones (iOS 15 or later) and Android phones (Chrome 109 or later), sometimes on weak mobile data, all possibly behind one venue Wi-Fi address.

### Role-based access

There is one human role (key holder) and three trust zones:

| Zone | Holds | Can | Cannot |
|---|---|---|---|
| Public (phone) | an item code from the QR | read that item's public name, open/closed state and form; submit while open | list items, read any submission, change anything |
| Key holder (desktop) | the workspace key | everything in the workspace: items, sessions, forms, live questions, rotate the key | read the Google credentials; open a sheet unless Google sharing allows it |
| Relay only | Google client ID, secret and refresh token (Cloudflare secrets) | write to the NGO's Drive files it created | — |

The desktop app never holds Google credentials and never calls Google.

## 4. Functional requirements

Priorities: P0 must ship in v1, P1 should ship in v1, P2 later.

- FR-1 (P0) Workspace creation, join by key, key stored in the OS credential store, key rotation. US-001–US-011.
- FR-2 (P0) Home list of classes and events with Open now / Not open, create, open. US-012–US-014, US-018, US-019. Rename, archive, delete (P1): US-015–US-017.
- FR-3 (P0) Start and Stop session, server-side open state, auto-stop at 12 hours, tab naming. US-020–US-026.
- FR-4 (P0) Class host screen with live bubbles and counter. US-027–US-029, US-031, US-032. Hide bubble (P1): US-030.
- FR-5 (P0) QR window and fullscreen on an extended display with defined fallbacks. US-033–US-038. Keep display awake (P1): US-039.
- FR-6 (P0) Event form builder with four question types, required, reorder, autosave, lock while open. US-040–US-047.
- FR-7 (P0) Event live respondent count. US-048–US-050.
- FR-8 (P0) Phone pages for every designed state. US-051–US-064.
- FR-9 (P0) Google Sheets logging with queue and retry, fake driver for the build. US-065–US-073.
- FR-10 (P0) Abuse protection on public endpoints. US-074–US-076.
- FR-11 (P0) Host degraded states. US-077–US-079.
- FR-12 (P0) Install, update, uninstall, runtime contracts, relay safety and housekeeping. US-080–US-091.
- FR-13 (P2) CSV export from the relay, Turnstile challenge, display picker for three or more monitors, recreate a deleted spreadsheet, owned domain. Not specified as stories in v1.

## 5. User experience

### Entry points

- Desktop: first launch opens Connect (B0). Later launches open Home (B1).
- Phone: scanning the QR opens `/c/<code>` (class) or `/f/<code>` (event) on the relay.

### Core experience

1. Host opens the app, picks "Contracts 101" on Home, lands on the class screen (B2), presses Start session.
2. Host presses Show QR code (B3), then Fullscreen. The QR fills the projector (B4).
3. Audience scans, types a question (B9), sends, sees Question sent (B10).
4. The bubble appears on the host screen within about 3 seconds, newest first, highlighted. The counter goes up. The row appears in the class's spreadsheet in a tab named "1 Dec 2026".
5. Host presses Stop session. Phones that scan now see Not open right now (B13).

Events follow the same pattern with the builder (B5), the respondent count (B6) and the form (B11, B12).

### Advanced features

- Two laptops on one workspace see the same items, states and bubbles.
- Settings: copy key, rotate key, disconnect, server and Google status, app version and updates.
- Hide a spam bubble (P1).

### UI/UX highlights

- Styling follows the canvas: maroon #6B0A0C, forest green #146B3A, brick #792619, cream #F1EADE, DM Sans body, Libre Baskerville display. Fonts are bundled, never loaded from Google Fonts.
- QR screens: black background, QR on a white tile, large text.
- Every failure shows a plain sentence and, where useful, a small technical line (for example "Error: no response from <host>").

### Not yet designed (gaps) and the minimal behaviour adopted

| Gap | Minimal behaviour | Stories |
|---|---|---|
| Settings screen | Gear button on Home opens Settings, built from the canvas's existing components. Sections: Workspace (masked key, Show, Copy key, Rotate key, Disconnect this computer), Status (server, Google, waiting writes), App (version, Check for updates). | US-007–US-010, US-078, US-082 |
| Create, rename, delete, archive | Create uses the existing B1 dialog. Rename, Archive and Delete sit in a "More" menu on each item screen header. Archive and Delete need the session stopped. Delete asks for confirmation and never deletes the spreadsheet. Home gains a "Show archived" link under the list. | US-013–US-017 |
| App updates | Home shows a non-blocking banner when an update is ready. Installing needs one click and never happens automatically while a live screen is open. | US-082 |
| Host view when relay or Google is unreachable | A banner at the top of every screen: brick for "Can't reach the server", amber for Google problems, with a count of waiting writes. Start and Stop are disabled while the relay is unreachable. | US-077–US-079 |

## 6. Narrative

I teach Contracts 101 on Tuesday evenings in a borrowed room with a projector and patchy Wi-Fi. I open the app, click my class and press Start session; the button turns into Stop session and the tag says Receiving questions. I click Show QR code, drag the little black window towards the projector and press Fullscreen, and the code fills the wall with "Scan to ask your questions" above it. A minute later the first bubble slides in at the top, outlined in maroon, then three more. Someone's phone drops off the Wi-Fi mid-send and their question stays in the box with Send again under it; when they tap it, the bubble arrives once, not twice. At the break I stop the session, and the next morning the whole evening is in the spreadsheet under a tab called "1 Dec 2026", every row with the date, time, class name and question.

## 7. Success metrics

### User-centric metrics

- Median time from phone Send to bubble on the host screen: 3 seconds or less on venue Wi-Fi (measured in the QA pass by stopwatch over 10 sends).
- Phone flow from scan to Question sent: under 30 seconds for a first-time user in the QA pass.
- Zero lost submissions in the QA fault drills (relay offline, Google failing, laptop asleep).

### Business metrics

- Running cost: USD 0 per month at under 40 people per room and up to 20 sessions per day.
- At least 4 classes or events run through the tool within a month of v1.

### Technical metrics

- Relay requests per 3-hour session with 40 phones and one host laptop: about 6,000, well under the 100,000 per day free cap (see 8.6).
- Google write calls per item stay under 30 per minute during a 40-person burst.
- Coverage checksum: every non-manual criterion covered; every manual criterion has a dated result in MANUAL-CHECKS.md before release.

## 8. Technical considerations

### 8.1 Architecture

```
Phone browser ──HTTPS──▶ Relay (Cloudflare Worker + D1 + static assets)
                              │  serves /c/<code>, /f/<code>, /api/public/*
Desktop app (Tauri) ─HTTPS──▶ │  /api/* with Authorization: Bearer <workspace key>
                              │
                              └──▶ Google Sheets + Drive APIs (OAuth, NGO Gmail)
```

- Monorepo, npm workspaces: `apps/desktop` (Tauri v2, React, TypeScript, Vite), `apps/relay` (Cloudflare Worker, TypeScript, D1 migrations, audience React app built to static assets), `packages/shared` (types, validation, formatters, API contract), `crates/display-logic` (pure Rust monitor-selection logic with no Tauri dependency).

### 8.2 Decisions and their defence

#### 8.2.1 Relay hosting: Cloudflare Workers Free

- Workers Free gives 100,000 requests a day and 10 ms of CPU per request; waiting on fetch or database calls does not count as CPU. Static assets (the phone pages, fonts, scripts) are served free and do not count as requests.
- Cost at this scale: USD 0. A 3-hour, 40-person session uses about 6,000 requests (8.6). The cap allows about 15 such sessions a day.
- Upgrade path: Workers Paid is USD 5 a month and removes the daily cap. Nothing in the design changes.
- Defence: no server to patch, a free HTTPS address immediately, D1 database and cron in the same free plan, and local development (`wrangler dev`) and tests run without any Cloudflare account, which matters because the account will not exist when building starts.

#### 8.2.2 State: Cloudflare D1, with Sheets as the human-readable log

- D1 (SQLite) holds the workspace, items, event questions, sittings (open or stopped), submissions and the write queue. Free plan: 5 GB, 5 million rows read and 100,000 rows written per day.
- Google Sheets is write-only from the relay's point of view: the relay never reads answers back from a sheet.
- Defence: Sheets allows 60 write requests per minute per user per project and 300 per project. A Sheets-only design would make every host poll and every phone submit a Sheets call, hitting that limit with one busy class, adding seconds of latency and making "is this session open?" depend on Google being up. With D1, phones and hosts never wait on Google.

#### 8.2.3 Live updates: polling, not server-sent events

- The desktop polls `GET /api/items/:id/live?after=<cursor>` every 2 seconds on a live screen and `GET /api/items` every 10 seconds on Home, one request in flight at a time, 8-second timeout, backoff 2, 4, 8, 15 seconds on failure.
- Defence: a Worker cannot push a database change to an open stream without Durable Objects; an SSE handler would itself poll D1 in a loop. Client polling is simpler, testable, survives laptop sleep with no reconnect logic, and costs about 1,800 requests per hour per laptop. Revisit with Durable Objects plus WebSockets only if 3-second latency proves too slow.

#### 8.2.4 Google account: OAuth for the NGO Gmail account (option b)

The NGO account is a plain @gmail.com account.

- Option a (service account) is rejected. Service accounts created after 15 April 2025 get no Drive storage and cannot own files; they only work inside Shared Drives, which need Google Workspace. A plain Gmail account has no Shared Drives, so option a cannot work here at all. Even on Workspace it needs an admin to allow external members in a Shared Drive and service-account key creation, which new organisations block by default.
- Option b is chosen: an OAuth client in a Google Cloud project created while signed in as the NGO Gmail account, user type External, publishing status In production, scope `https://www.googleapis.com/auth/drive.file` only. The relay stores the client ID, client secret and a refresh token as Cloudflare secrets. Spreadsheets are created by the NGO account and owned by it. `drive.file` is non-sensitive, so no Google verification is needed, and it limits the relay to files it created.
- Failure modes and what the product does:
  - Testing status: refresh tokens expire after 7 days. Avoided by publishing to In production before creating the token. A token made while in Testing still expires; SETUP.md has the owner make the token after publishing.
  - Token unused for 6 months: expires. The relay refreshes it weekly (US-090).
  - Access revoked in the Google account's security page, or the client secret reset: Google returns `invalid_grant`. The relay marks Google as needing reconnection, keeps every answer queued, and the host sees an amber banner (US-070, US-078). Fix: SETUP.md part F.
  - "Blocked by admin": does not apply to a Gmail account. If the NGO later moves to Google Workspace, an admin can block unconfigured third-party apps; the fix is the admin marking this client ID as trusted (SETUP.md part F gives the exact request).
  - File ownership: files are owned by the NGO Gmail account. If someone transfers ownership or moves a spreadsheet out of reach, the relay loses access to it (US-071).
  - Quota: 60 writes per minute per user. The relay batches rows (US-069) and stays under 30 per item per minute.
- Fallback if the NGO account cannot be used (for example a future Workspace admin refuses): create a dedicated Gmail account held by the NGO (recovery email set to the NGO account), run the same OAuth setup with it, and share its "Ask & Feedback" Drive folder with the NGO account as Editor. Files are then owned by an NGO-controlled account rather than the main one. Until Google works, answers stay queued in the relay; nothing is lost while the relay's retention rules hold (US-089 never purges unwritten answers).

#### 8.2.5 Workspace key security

- Format: 16 characters from the Crockford base-32 alphabet, shown as four groups of four (`K7QM-4TX9-WR2D-8HNB`). That is 80 random bits.
- What a holder can do: list, create, rename, archive and delete items; start and stop sessions; edit forms; read live class questions and counts; hide bubbles; rotate the key (locking out everyone else). They cannot read Google credentials, open a sheet without Google permission, or read event answers through the app.
- Storage on the laptop: the OS credential store (macOS Keychain, Windows Credential Manager) through a Rust command; never in localStorage, files, logs or URLs. On the relay: only a SHA-256 hash.
- Brute force: 10 failed key attempts per network address per 10 minutes, then 429. With 80 bits this makes guessing infeasible.
- Rotation: Settings › Rotate key creates a new key, shows it once, and invalidates the old one immediately. Other laptops get a clear reconnect screen.
- Lost key: there is no recovery inside the app. The owner asks Claude in the desktop app to reset it with `scripts/reset_key.py`, which installs a new key hash in the relay database (SETUP.md part H).

#### 8.2.6 QR URL design

- Content: `<PUBLIC_BASE_URL>/c/<code>` for a class, `<PUBLIC_BASE_URL>/f/<code>` for an event. The 6-character code is random, permanent and never reused. The path shape is a permanent contract.
- `PUBLIC_BASE_URL` is relay configuration, returned to the desktop by `GET /api/status`, so changing it needs no app update.
- What a durable QR needs: an owned domain (about USD 10–15 a year) pointed at the relay. Then moving hosting means pointing the domain elsewhere and keeping the `/c/` and `/f/` paths.
- Current choice: no domain. QRs use the relay's free `*.workers.dev` address.
- Cost of skipping: on-screen QRs are generated live from the current base URL, so they always work. Printed or shared QR images break if the Worker leaves this Cloudflare account or the workers.dev subdomain changes. If a domain is bought later, the workers.dev address keeps working as long as the Worker stays on this account, so old prints keep working. Recommendation: buy the domain before printing any QR on paper.

#### 8.2.7 Abuse protection without logins

- Validation and size limits on every public request (US-074).
- Rate limits stored in D1 counters, keyed by item and by salted network-address hash, generous per address because a whole room may share one venue Wi-Fi address (US-075).
- Values written to Sheets with `valueInputOption=RAW`, so text starting with `=` is stored as text (US-076).
- Host can hide a bubble after the fact (US-030).
- P2: Cloudflare Turnstile on the phone pages if spam appears.

#### 8.2.8 Failure handling

| Failure | Behaviour | Stories |
|---|---|---|
| Phone loses connection on Send or Submit | Text or answers stay on screen and in the tab's session storage; Send again reuses the same submission ID, so a resend that already landed is not duplicated | US-055, US-060 |
| Relay down | Phones show Can't reach the server; host shows a brick banner, keeps the last data, disables Start/Stop | US-062, US-077 |
| Google failing or over quota during an event | Every accepted submission sits in the D1 queue with its row number already fixed; the relay retries with backoff; writes are idempotent | US-069, US-070, US-078 |
| Host laptop sleeps mid-session | The session stays open on the relay; phones keep submitting; on wake the app catches up from its cursor; sessions auto-stop after 12 hours | US-026, US-024 |

#### 8.2.9 Tauri: detecting extended displays and fullscreen on the second one

Pressure test, with what was found:

- Tauri 2.12 (26 Sep 2026) added `setFullscreenOnMonitor`, which makes a window fullscreen on the monitor containing a given physical point. Before it, fullscreen always applied to the window's current monitor.
- Tauri 2.10 (2 Feb 2026) added `set_simple_fullscreen` on `WebviewWindow`; on macOS it fills the screen without creating a new Space.
- Known bugs: on macOS a window created with an x/y position is not placed on the second display (Tauri issue 12167, open), and on macOS with mixed scaling, monitor positions mix scaled offsets with unscaled sizes (issue 7890, open).
- macOS native fullscreen on a secondary display needs "Displays have separate Spaces" turned on; without it the app is forced back to a window.

So the design does not assume it works. It:

1. Picks the target monitor in pure, unit-tested Rust (`crates/display-logic`): any monitor other than the one holding the main window; if several, the one already holding the QR window, else the largest; if none, the QR window's own monitor (US-035, US-036).
2. Tries strategies in order and checks each by reading back the window's monitor and size: (a) `set_fullscreen_on_monitor` at the target's centre; (b) macOS only: move the window onto the target, then `set_simple_fullscreen`; (c) borderless cover: no decorations, always on top, positioned and sized to the target's bounds. It records which strategy worked.
3. Is proven in session S1 on real hardware before any feature work depends on it, with a manual matrix: macOS with a second display at a different scale, "separate Spaces" on and off, mirrored mode; Windows 10 and 11 with extended and duplicate modes and mixed DPI. Windows checks wait for a Windows machine (owner has none yet).

### 8.3 Shared contracts

Every session may read this section alongside its own area.

**SC-1 Item code.** 6 characters from `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, random, unique across all items ever created (deleted codes are never reused). Paths: class `/c/<code>`, event `/f/<code>`. Lowercase input is uppercased before lookup.

**SC-2 Workspace key.** 16 characters, same alphabet. Display: groups of 4 joined by `-`. Normalise input: uppercase; remove spaces and `-`; map `O`→`0`, `I`→`1`, `L`→`1`; any other character outside the alphabet makes the key invalid. Relay stores `sha256(normalisedKey)` as lowercase hex. Header: `Authorization: Bearer <normalisedKey>`.

**SC-3 Time.** The relay stores UTC milliseconds. All display and sheet values use Singapore time, fixed UTC+08:00 (no daylight saving). Formats: date `1 Dec 2026` (no leading zero, English 3-letter month); host and phone time `7:48 pm`; sheet Time column `7:48:05 pm`; midnight is `12:00 am`, noon `12:00 pm`. Implemented once in `packages/shared` without relying on `Intl` time zones. Test clock: `2026-12-01T11:30:00Z` = 1 Dec 2026 7:30 pm SGT.

**SC-4 Tab title.** The SGT date of the sitting's start, formatted per SC-3. The first sitting of an item on that date gets the bare date; the nth gets `<date> (n)`. If the spreadsheet already holds a tab with that title (for example made by hand), the next free number is used and the actual title is stored.

**SC-5 Item status and meta.** Status is "Open now" when the item has an open sitting, else "Not open". Meta strings (counts from the relay, formatting in `packages/shared`):
- Class: `{s} sittings held. {q} questions logged. Last run {date}.`; with no sittings: `New. No questions yet.`
- Event: `{n} feedback questions. {r} responses logged. Last run {date}.`; with no sittings and no questions: `New. Add your first question.`; with questions but no sittings: `{n} feedback questions. No responses yet.`
- Singular forms: `1 sitting held`, `1 question logged`, `1 feedback question`, `1 response logged`.
- "Logged" counts submissions accepted by the relay, including hidden ones.

**SC-6 Event form limits.** Form title 1–120 characters (defaults to the event name), description 0–500. 1–30 questions to start a session. Question text 1–300. Types: `short` (answer 1–300), `paragraph` (answer 1–2000), `multiple_choice` (exactly one option), `checkboxes` (any number of options; required means at least one). Options: 1–20 per choice question, each 1–100 characters, unique within the question after trimming (case-insensitive). Unanswered optional questions are empty strings in the sheet.

**SC-7 Text rules.** Lengths count Unicode code points (`[...s].length`), identically on phone and relay. Before counting: `\r\n` and `\r` become `\n`; control characters other than `\n` are removed; leading and trailing whitespace is trimmed; three or more consecutive newlines become two. Class question: 1–300 after this.

**SC-8 Sheet columns.** Class: `Date | Time | Class name | Question`. Event: `Date | Time | Event name | <question 1 text> | … | <question n text>` in the order snapshotted at Start. Checkbox answers: selected option texts in option order, joined with `, `. Date and Time are the relay's receipt time (SC-3). Name columns use the item name snapshotted at Start. All values written with `valueInputOption=RAW`. Header in row 1; data from row 2.

**SC-9 API.** JSON over HTTPS. Errors: `{ "error": { "code": "<CODE>", "message": "<plain sentence>", "detail": <optional> } }`. Host routes need `Authorization: Bearer <key>`; public routes ignore it.

| Method and path | Auth | Purpose | Success | Notable errors |
|---|---|---|---|---|
| POST /api/workspace | none | create the one workspace with a key generated on the desktop, body `{key}` | 201; 200 on an identical retry | 409 WORKSPACE_EXISTS (counts as a failed key attempt) |
| GET /api/workspace/verify | key | check a key | 200 | 401 KEY_INVALID, 429 KEY_RATE_LIMITED |
| POST /api/workspace/rotate | key | replace the key with one generated on the desktop, body `{newKey}` | 200 | 401, 422 |
| GET /api/status | key | relay, Google and config status | 200 `{publicBaseUrl, google:{state,lastError,lastSuccessAt}, pendingWrites, serverTime}` | 401 |
| GET /api/items?archived=1 | key | list items with counts and status | 200 `{items:[...]}` | 401 |
| POST /api/items | key | create `{kind,name}` | 201 item | 422 VALIDATION, 409 NAME_TAKEN |
| GET /api/items/:id | key | one item, with form for events | 200 | 404 NOT_FOUND |
| PATCH /api/items/:id | key | `{name}` or `{archived}` | 200 | 409 SESSION_OPEN, 409 NAME_TAKEN, 422 |
| DELETE /api/items/:id | key | soft delete | 204 | 409 SESSION_OPEN |
| PUT /api/items/:id/form | key | replace form `{title,description,questions,version}` | 200 `{version}` | 409 SESSION_OPEN, 409 FORM_STALE, 422 |
| POST /api/items/:id/session/start | key | open a sitting | 200 `{sitting}` (also when already open) | 422 FORM_EMPTY, 409 ITEM_ARCHIVED |
| POST /api/items/:id/session/stop | key | close the open sitting | 200 (also when already stopped) | — |
| GET /api/items/:id/live?after=<seq> | key | live feed | 200 `{open, sitting, count, lastAt, questions:[{id,seq,text,receivedAt}], hiddenIds, cursor, pendingWrites, google}` | 404 |
| POST /api/items/:id/questions/:qid/hide | key | hide a bubble | 200 | 404 |
| GET /api/public/items/:code | none | phone view of an item | 200 `{kind,name,open,sittingId,form?}` | 404 NOT_FOUND |
| POST /api/public/items/:code/submissions | none | submit `{submissionId,sittingId,text}` or `{submissionId,sittingId,answers}` | 201 `{status:"received"}`; 200 same body on a repeated submissionId | 409 SESSION_CLOSED, 409 FORM_CHANGED, 422 VALIDATION, 413 TOO_LARGE, 429 RATE_LIMITED `{retryAfter}` |

Other codes: 500 MISCONFIGURED (US-088), 404 for every unknown route. `submissionId` is 32 lowercase hex characters generated on the phone with `crypto.getRandomValues`.

Response shapes and rules not obvious from the table:

- Item (list and get): `{id, kind, name, code, status, archived, sittingsCount, submissionsCount, questionCount, lastRunAt, spreadsheetUrl, spreadsheetState: "pending"|"ready"|"missing", createdAt}`; GET /api/items/:id adds `form: {title, description, version, questions:[{id, text, type, required, options}]}` for events. The list response is `{items, archivedCount}`.
- Public `form` is `{title, description, questions:[{id, text, type, required, options}]}`, taken from the open sitting's snapshot when open, else from the current form.
- `live.sitting` is `{id, startedAt, stoppedAt, stopReason: "host"|"auto"|null, tabTitle}`, or null when the item was never run. `live.google` and `status.google` are `{state: "ok"|"degraded"|"needs_reconnect"|"fake", lastError, lastSuccessAt}`.
- Further error codes: 422 FORM_EMPTY and FORM_INVALID (`detail: {questionIndex, rule}`) on event Start; 409 ITEM_ARCHIVED on Start of an archived item.
- CORS: host routes answer preflight and add `Access-Control-Allow-Origin` only for these exact origins: `tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`, and in development `http://localhost:1420` (Tauri dev) and `http://localhost:4173` (Vite preview used by the desktop Playwright suite). Allowed headers: `Authorization, Content-Type`. Public routes are same-origin and send no CORS headers.

**SC-10 Polling.** Live screens: every 2 s. Home: every 10 s. Settings status: on open and every 10 s. One request in flight per poller; 8 s timeout; after a failure wait 2, 4, 8, then 15 s repeatedly; first success returns to the normal interval.

**SC-11 Configuration.**
- Relay vars: `ENVIRONMENT` (`development` | `production`), `GOOGLE_DRIVER` (`fake` | `real`), `PUBLIC_BASE_URL`, `DRIVE_FOLDER_NAME` (default `Ask & Feedback`).
- Relay secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `RATE_SALT`.
- Desktop build: `VITE_RELAY_URL`. Updater public key in `tauri.conf.json`; private key and password only in GitHub secrets `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- `.dev.vars.example` and `.env.example` list every name with no values.

**SC-12 Sheets driver interface** (owned by area K):
```ts
interface SheetsDriver {
  ensureFolder(name: string): Promise<{ folderId: string }>;
  createSpreadsheet(title: string, folderId: string): Promise<{ spreadsheetId: string; url: string }>;
  renameSpreadsheet(spreadsheetId: string, title: string): Promise<void>;
  ensureTab(spreadsheetId: string, desiredTitle: string, header: string[]): Promise<{ sheetId: number; title: string }>;
  writeRows(spreadsheetId: string, tab: { sheetId: number; title: string }, rows: { rowNumber: number; values: string[] }[]): Promise<void>;
  findTabTitle(spreadsheetId: string, sheetId: number): Promise<string | null>;
  refreshToken(): Promise<void>;
}
// Errors are thrown as SheetsError with kind: 'auth' | 'rate' | 'not_found' | 'tab_missing' | 'transient' | 'invalid'
```

**SC-13 Limits.**

| Limit | Value | Response |
|---|---|---|
| Class submissions per device ID per item | 5 per 60 s | 429 |
| Event submissions per device ID per item | 3 per 60 s | 429 |
| Submissions per address hash per item | 60 per 60 s | 429 |
| Submissions per item | 300 per 60 s | 429 |
| Unknown-code lookups per address hash | 30 per 60 s | 429 |
| Failed key attempts per address hash | 10 per 10 min | 429 KEY_RATE_LIMITED |
| Request body, class submit | 8 KB | 413 |
| Request body, event submit | 64 KB | 413 |

Device ID: random 32-hex value in the phone's localStorage, sent as `X-Device-Id`; a missing or malformed one is replaced by the address hash. Address hash: `sha256(RATE_SALT + utcDate + clientAddress)`; counters older than 24 h are deleted. Each window starts at the first counted request for that key and lasts the stated period; the first request after it ends starts a new window.

**SC-14 Retention.** Submissions written to Sheets are deleted from D1 30 days after the sitting stops. Unwritten submissions are never purged. Sitting rows, counts and items are kept.

**SC-15 Data model** (owned by area N, US-091; all in `apps/relay/migrations/0001_init.sql`). IDs are text, `<prefix>_<20 lowercase base-32 characters>` with prefixes `it_`, `st_`, `fq_`, `jb_`. Times are UTC milliseconds (INTEGER).

| Table | Columns |
|---|---|
| `workspace` | `id` (=1), `key_hash`, `created_at`, `rotated_at` |
| `items` | `id`, `kind`, `name`, `code` UNIQUE, `form_title`, `form_description`, `form_version`, `spreadsheet_id`, `spreadsheet_url`, `spreadsheet_state` ('pending','ready','missing'), `flush_lease_until`, `archived_at`, `deleted_at`, `created_at`, `updated_at` |
| `form_questions` | `id`, `item_id`, `position`, `text`, `type`, `required`, `options_json` |
| `sittings` | `id`, `item_id`, `started_at`, `stopped_at`, `stop_reason`, `tab_title`, `sheet_id`, `name_snapshot`, `questions_snapshot_json`, `form_version`, `next_row` (starts 2), `submission_count` |
| `submissions` | `seq` INTEGER PRIMARY KEY AUTOINCREMENT, `submission_id` UNIQUE, `sitting_id`, `item_id`, `received_at`, `row_number`, `payload_json`, `hidden`, `sheet_status` ('pending','written'), `attempts`, `next_attempt_at`, `written_at`, `last_error`; UNIQUE (`sitting_id`, `row_number`) |
| `sheet_jobs` | `id`, `item_id`, `sitting_id`, `kind` ('create_spreadsheet','rename_spreadsheet','ensure_tab'), `status` ('pending','done'), `attempts`, `next_attempt_at`, `last_error`, `created_at` |
| `rate_counters` | `key`, `window_start`, `count`; PRIMARY KEY (`key`, `window_start`) |
| `google_state` | `id` (=1), `state`, `last_error`, `last_success_at`, `last_failure_at`, `last_probe_at` |
| `kv` | `key` PRIMARY KEY, `value`, `expires_at` (Drive folder ID, cached access token) |
| `fake_sheets` | `spreadsheet_id`, `sheet_id`, `title`, `cells_json`, `meta_json` (fake driver only; never read by production code paths) |

A partial unique index on `sittings(item_id) WHERE stopped_at IS NULL` enforces one open sitting per item.

### 8.4 Integration points

- Google Sheets API v4 (`spreadsheets.create`, `spreadsheets.batchUpdate` addSheet, `spreadsheets.values.batchUpdate`, `spreadsheets.get`) and Drive API v3 (folder create, file update for rename and parent), all with `drive.file`.
- Google OAuth token endpoint for refresh-token exchange.
- GitHub Releases as the update source (`latest.json`, signed with the Tauri updater key).

### 8.5 Data storage and privacy

- D1 in the owner's Cloudflare account; location hint Asia-Pacific.
- Personal data: free-text questions and answers (which may contain names), and short-lived salted address hashes. No names are requested except where the host adds a question such as "Your name (optional)".
- Retention per SC-14. Google Sheets retention is the owner's responsibility.
- Logs never contain the workspace key, Google tokens or submission text; they contain item IDs, codes and error kinds.

### 8.6 Scalability and performance

| Traffic for one 3-hour session, 40 phones, 1 host laptop | Requests |
|---|---|
| Host live polling every 2 s | 5,400 |
| Phone page API reads (static files are free) | 40–80 |
| Submissions (2–3 each) | 80–120 |
| Cron every minute (whole day) | 1,440 |
| Total, about | 7,000 |

- D1 writes per submission: about 5 rows (submission, sitting counter, rate counters). 100,000 per day allows about 20,000 submissions a day.
- Host latency target: submission to bubble within 3 s at the 2 s poll.
- Sheets: one batched write per item per flush, flushes at most every 2 s per item.

### 8.7 Target environments and runtime baseline

| Target | Minimum | Engine | How it is proven |
|---|---|---|---|
| macOS host | macOS 12 Monterey, Apple Silicon and Intel (universal build) | WKWebView, about Safari 15 | Playwright WebKit stand-in for UI; API scan against Safari 15; `[manual]` real-app check per release |
| Windows host | Windows 10 22H2 and Windows 11, x64 | WebView2 Evergreen (Chromium, self-updating; installer bootstraps it if missing) | Playwright Chromium stand-in; `[manual]` real-app check per release on a volunteer PC |
| iPhone | iOS 15.0 Safari | WebKit | Playwright WebKit with iPhone 13 emulation; API scan against Safari 15.0 |
| Android | Chrome 109 | Blink | Playwright Chromium with Pixel 7 emulation; API scan against Chrome 109 |

Critical-path dependencies and the platform features they need:

- `qrcode` (QR as SVG, desktop): plain JS, no browser API beyond DOM.
- React 19 on Safari 15: supported; checked by the WebKit run.
- Phone pages must not use APIs newer than the baseline. Examples that would break iOS 15.0: `crypto.randomUUID`, `structuredClone`, `Array.prototype.at`, `Object.hasOwn` (all Safari 15.4). The scan in US-085 must fail on each.
- Tauri ≥ 2.12 for `setFullscreenOnMonitor`; `keyring` crate (macOS Keychain, Windows Credential Manager); `keepawake` crate for display sleep assertions (macOS IOKit, Windows `SetThreadExecutionState`). Each is exercised in S1/S6 on the Mac; Windows by the volunteer check.

### 8.8 Distribution, versioning and updates

- Releases: GitHub Releases on the public repo, built by GitHub Actions with `tauri-action` when the owner starts the Release workflow; the workflow creates the tag `v<version>`.
- Test builds: a separate Test build workflow, started by hand, produces installable macOS and Windows apps (with the display diagnostics screen) as workflow artifacts for the owner's manual checks. Build sessions run in Claude Code cloud sessions on Linux and cannot run the desktop app themselves.
- macOS: a universal `.dmg` for first install and `.app.tar.gz` plus signature for the updater. Ad-hoc signed (`signingIdentity: "-"`), not notarised. Apple Silicon refuses unsigned apps from the internet, so ad-hoc signing is the minimum.
- Windows: NSIS `-setup.exe`, per-user install (no admin rights), WebView2 bootstrapper embedded.
- Versions: plain `MAJOR.MINOR.PATCH`, no pre-release suffixes, one source of truth (`apps/desktop/package.json`) that `tauri.conf.json` reads.
- Updates: Tauri updater plugin checks `https://github.com/<owner>/<repo>/releases/latest/download/latest.json` at launch and every 6 hours; signature checked against the public key in the app. Must survive an update: the key in the OS credential store and the app identifier `org.askfeedback.desktop` (changing the identifier later orphans stored keys and breaks updates).
- Unverified until checked on a device (marked `[manual]` in US-080–US-083): exact Gatekeeper wording and the location of "Open Anyway" under System Settings › Privacy & Security on macOS 15 and later; the SmartScreen "More info › Run anyway" wording; whether macOS asks for the login password to let an updated ad-hoc-signed build read its Keychain item; whether updater-downloaded files skip Gatekeeper and SmartScreen.

### 8.9 Build and CI budget

- Public repository: GitHub-hosted standard runners are free for public repos (owner to confirm on the repo's Actions usage page before the first release).
- Rules anyway, to keep runs short: docs-only pushes run nothing (path filters); PR checks run Linux jobs only (unit, relay, Playwright, Rust logic crate); macOS and Windows builds run only when the owner starts the Test build or Release workflow from the Actions tab; newer pushes cancel older runs; Rust, npm and Playwright caches on.
- Expected per PR: about 8–12 Linux minutes. Per release or test build: one macOS universal build and one Windows build, about 25 minutes.
- Never put `[skip ci]` in a commit message that a release tag will point at; it also suppresses the tag's workflow.

### 8.10 Rejected alternatives

- Service account for Google: impossible with a Gmail account (8.2.4).
- Google Sheets as the only database: quota and latency (8.2.2).
- Google Apps Script as the relay: owned by the NGO account and no OAuth setup, but a hard limit of about 30 simultaneous executions per user, no database, slow cold starts and a long opaque URL.
- Vercel Hobby: terms limit it to personal, non-commercial use; still needs an external database.
- Supabase Free: pauses projects after a week without activity, which a weekly class would hit.
- Server-sent events or WebSockets: need Durable Objects for push; polling is enough at this scale (8.2.3).
- Cloudflare Rate Limiting binding: approximate per location and hard to test locally; D1 counters are exact and testable.
- Storing the key in a file or localStorage: readable by any process and copied into backups; the OS store is the minimum.
- Electron: larger installers and its own Chromium; Tauri was a locked decision.

### 8.11 Known limitations

- Anyone with the workspace key has full control of the workspace until the key is rotated.
- A distributed flood from many addresses can exhaust the free plan's 100,000 daily requests; the relay then returns Cloudflare error 1027 until midnight UTC (8 am SGT). Mitigation: Workers Paid (USD 5/month) removes the cap.
- Rate limits per device ID are bypassable by clearing browser storage; per-address limits remain.
- Without a domain, printed QRs depend on this Cloudflare account (8.2.6).
- Unsigned apps show OS warnings on first install; macOS may also ask for the login password after each update to read the stored key.
- Answers a phone never delivered to the relay are lost when the tab is closed.
- If a spreadsheet is deleted in Drive, the relay keeps the queued rows but cannot recreate the sheet in v1 (P2).

### 8.12 Potential challenges

- Multi-monitor behaviour differs by OS, scale and Spaces setting; proven only by the S1 manual matrix.
- No Windows machine yet: every Windows `[manual]` criterion is pending until one is available.
- Google consent screens and Cloud console labels change often; SETUP.md marks them unverified.
- The Workers Free plan allows 10 ms of CPU per request and per cron run. A 200-row flush is expected to fit but is unmeasured; S4 measures it and lowers the batch size if it exceeds 5 ms.

## 9. Milestones and sequencing

### Project estimate

11 Claude Code build sessions (S0–S10) plus one QA pass and 2–3 fix sessions; roughly 3–5 weeks part-time.

### Team size

One owner running Claude Code sessions, plus one volunteer with a Windows PC for manual checks.

### Suggested phases

1. Setup (owner, longest lead first): GitHub repo, updater key and cloud environment before S0 (repo and key already done); Google OAuth any time (about an hour); the Cloudflare cutover after S8 (CUTOVER.md, run by Claude on the owner's Mac). Nothing external blocks S0–S9, which run on the fake Google driver and local D1.
2. Platform risk first: S0 scaffold and harness, S1 QR window and second-display spike with the manual matrix.
3. Relay: S2 core, S3 sessions and submissions, S4 Google and queue.
4. Surfaces: S5 phone pages, S6 desktop shell and key, S7 Home and items, S8 class host, S9 event builder and live.
5. Ship: cutover (after S8); S10 updates and release pipeline; QA pass; fix sessions; first release.

External gates, separate from development time:

- A Windows PC for the Windows manual checks: unknown date; blocks the Windows parts of US-035–US-039, US-081–US-084 sign-off, not the build.
- Google OAuth: about 1 hour of owner setup; no Google review needed for `drive.file`.
- Domain (optional, skipped for now): minutes to buy, up to a day for DNS.

## 10. User stories

Conventions for every area:

- Each criterion has a permanent ID. Criteria start with the layer that owns them: (relay), (desktop), (phone), (shared), (rust), (ci). A story can span layers; each session builds only the criteria its prompt lists.
- `[manual]` marks a criterion only a person can verify. It names who checks it and when. It is never counted as automated coverage.
- Fixed test data: clock `2026-12-01T11:30:00Z` (1 Dec 2026 7:30 pm SGT); class "Contracts 101, Tuesday evening" with code `MN4K7Q`; event "Annual Community Dinner" with code `RT8W3H`; workspace key `K7QM-4TX9-WR2D-8HNB`.
- Design "Preview:" controls on the boards are prototype-only and never ship.

### Area A · Workspace and key

**Owns:** `workspace` table use, key auth middleware, key rate limiting, `/api/workspace*` routes; desktop Connect screen (B0), Settings › Workspace, credential-store commands.
**Depends on:** SC-2, SC-9, SC-13, SC-15; US-091 (tables).

#### US-001 · Start a new workspace

- **Description:** As a host on the first computer, I want to start a new workspace so that my classes and events have a home online.
- **Acceptance criteria:**
  - `US-001-AC1` — (relay) POST /api/workspace with body `{key}` (a valid 16-character key per SC-2) on a relay with no workspace returns 201, and the `workspace` table then holds exactly one row whose `key_hash` is the SHA-256 hex of the normalised key; the key itself is stored nowhere.
  - `US-001-AC2` — (desktop) On Connect, "Start a new workspace" generates a key locally with a cryptographic random source, sends it, and on 201 shows it formatted `XXXX-XXXX-XXXX-XXXX` with a Copy button and the B0 warning "Anyone with this key can see and edit your classes, events and responses. Do not share it with your audience."
  - `US-001-AC3` — (desktop) Start stays disabled until "I have saved my key" is ticked; unticking disables it again.
  - `US-001-AC4` — (desktop) Copy puts the formatted key on the clipboard and the button reads "Copied" for 2 seconds.
  - `US-001-AC5` — (desktop) Pressing Start stores the key (US-004) and opens Home.
  - `US-001-AC6` — (desktop) The generated key is held in memory until Start; if the create request fails with no response, pressing the button again resends the same key, and a 200 or 201 counts as success.
  - `US-001-AC7` — (desktop) If the relay is unreachable, Connect shows "Can't reach the server. Check this computer's internet connection, then try again." and a technical line "Error: <reason> from <relay host>"; nothing is stored.

#### US-002 · Join a workspace with a key

- **Description:** As a host on a second computer, I want to enter the workspace key so that this laptop shows the same classes and events.
- **Acceptance criteria:**
  - `US-002-AC1` — (relay) GET /api/workspace/verify with `Authorization: Bearer <valid normalised key>` returns 200.
  - `US-002-AC2` — (desktop) Entering `K7QM-4TX9-WR2D-8HNB` and pressing Connect sends the normalised key once, stores it on 200 and opens Home.
  - `US-002-AC3` — (desktop) On 401 the field shows "That key was not found. Check for typos. Keys have 16 letters and numbers." with the B0 helper "Find it on your other computer: Settings, Workspace, Copy key."; nothing is stored; the typed value stays.
  - `US-002-AC4` — (desktop) On 429 the field shows "Too many tries from this network. Wait 10 minutes, then try again."
  - `US-002-AC5` — (desktop) Relay unreachable shows the US-001-AC7 message.
  - `US-002-AC6` — (desktop) While the request is in flight the button shows "Connecting…" and further presses send nothing.

#### US-003 · Key input checked while typing

- **Description:** As a host typing a key, I want the field to help me so that typos are caught before I press Connect.
- **Acceptance criteria:**
  - `US-003-AC1` — (desktop) The field formats as the user types: typing `k7qm4` shows `K7QM-4`.
  - `US-003-AC2` — (desktop) Connect is disabled after 15 valid characters and enabled after the 16th.
  - `US-003-AC3` — (desktop) Pasting `k7qm 4tx9 wr2d 8hnb` shows `K7QM-4TX9-WR2D-8HNB` and enables Connect.
  - `US-003-AC4` — (desktop) Typing `U` or `!` adds nothing and shows "That character can't be in a key." for 3 seconds.
  - `US-003-AC5` — (desktop) A 17th valid character is not added.
  - `US-003-AC6` — (desktop) Typing `O` shows `0`; typing `I` or `L` shows `1`.

#### US-004 · Key stored in the OS credential store

- **Description:** As the owner, I want the key kept in the operating system's credential store so that it is not lying around in files.
- **Acceptance criteria:**
  - `US-004-AC1` — (rust) Commands `key_get`, `key_set`, `key_delete` use service `org.askfeedback.desktop`, account `workspace-key`; unit tests run against the keyring crate's mock backend and cover set, get, overwrite and delete.
  - `US-004-AC2` — (desktop) After a successful connect, localStorage, sessionStorage and IndexedDB contain no string equal to the key or its normalised form (test with mocked IPC inspects all three).
  - `US-004-AC3` — (rust) The log redaction helper replaces any 16-character key-alphabet run in log lines with `[key]`; a test logs a line containing the fixture key and asserts it is absent.
  - `US-004-AC4` — (desktop) If `key_get` fails, the app shows Connect with "This computer couldn't read the saved key. Enter it again." and the technical line "Credential store error: <message>".
  - `US-004-AC5` — [manual] On the owner's Mac (macOS 12 or later) the entry appears in Keychain Access as `org.askfeedback.desktop`. Owner, after the cutover (CUTOVER.md step 12).
  - `US-004-AC6` — [manual] On Windows 10/11 the entry appears in Credential Manager › Windows Credentials. Volunteer, before the first release is shared.

#### US-005 · Relay rejects host calls without a valid key

- **Description:** As the owner, I want every host route to require the key so that phones and strangers cannot change anything.
- **Acceptance criteria:**
  - `US-005-AC1` — (relay) A test enumerates every route in the router table except `POST /api/workspace`, `/api/public/*` and `/__dev/*` (gated by US-073-AC4), calls each with no Authorization header, and gets 401 KEY_INVALID for every one; a newly added route without auth fails this test.
  - `US-005-AC2` — (relay) The same routes return 401 for a malformed header (`Bearer`, `Basic x`, a 15-character key) and for a well-formed unknown key, with identical code and message in all cases.
  - `US-005-AC3` — (relay) A 401 body contains only the error envelope.
  - `US-005-AC4` — (relay) GET /api/public/items/MN4K7Q returns exactly the keys `kind`, `name`, `open`, `sittingId`, and for events `form`; no item ID, spreadsheet URL, counts or other items' codes.
  - `US-005-AC5` — (relay) An OPTIONS preflight to a host route from `tauri://localhost` or `http://tauri.localhost` returns the SC-9 CORS headers; from `https://evil.example` it returns no `Access-Control-Allow-Origin` header.

#### US-006 · Wrong-key attempts are rate limited

- **Description:** As the owner, I want repeated wrong keys blocked so that nobody can guess the key.
- **Acceptance criteria:**
  - `US-006-AC1` — (relay) With a fixed clock, the 11th failed key attempt from one address hash within 10 minutes returns 429 KEY_RATE_LIMITED with `retryAfter` in seconds.
  - `US-006-AC2` — (relay) During the lockout, a correct key from that address also returns 429.
  - `US-006-AC3` — (relay) After the clock advances 600 seconds from the first counted failure, a correct key returns 200.
  - `US-006-AC4` — (relay) Successful authenticated requests do not increase the counter.

#### US-007 · Settings: show and copy the key

- **Description:** As a host, I want to see and copy the key in Settings so that I can connect another laptop.
- **Acceptance criteria:**
  - `US-007-AC1` — (desktop) Home has a Settings button (gear, aria-label "Settings") that opens Settings.
  - `US-007-AC2` — (desktop) Settings › Workspace shows the key masked as `••••-••••-••••-8HNB`.
  - `US-007-AC3` — (desktop) Show reveals `K7QM-4TX9-WR2D-8HNB`; Hide masks it; leaving Settings masks it.
  - `US-007-AC4` — (desktop) Copy key copies the formatted key and the label reads "Copied" for 2 seconds.

#### US-008 · Settings: rotate the key

- **Description:** As the owner, I want to replace the key so that someone who saw the old one is locked out.
- **Acceptance criteria:**
  - `US-008-AC1` — (relay) POST /api/workspace/rotate with the current key and body `{newKey}` (valid per SC-2, different from the current key) replaces the hash in one statement conditioned on the old hash, returns 200, and the old key gets 401 on the next request.
  - `US-008-AC2` — (relay) Repeating the same rotate request after it succeeded (authenticated with the new key, same `newKey`) returns 200 without change; two different rotations racing with the same old key leave exactly one new hash, and the loser gets 401.
  - `US-008-AC3` — (desktop) Rotate key asks "Rotate the workspace key? Every other computer will be disconnected and will need the new key." with Cancel and Rotate key.
  - `US-008-AC4` — (desktop) The new key is generated locally and saved in the credential store as `workspace-key-pending` before the request; on 200 it replaces `workspace-key` and the pending entry is deleted.
  - `US-008-AC5` — (desktop) If the request fails with no response, the app calls verify with the pending key: 200 means the rotation happened (commit it); 401 means it did not (delete pending, keep the old key, show "The key was not changed. Try again.").
  - `US-008-AC6` — (desktop) After success the new key is shown once with Copy and "I have saved my key"; Done stays disabled until ticked.
  - `US-008-AC7` — (desktop) Rotate key is disabled while the relay is unreachable.

#### US-009 · A rotated key disconnects other laptops cleanly

- **Description:** As a co-host whose key was rotated elsewhere, I want a clear message so that I know to ask for the new key.
- **Acceptance criteria:**
  - `US-009-AC1` — (desktop) When any host call returns 401 KEY_INVALID, the app deletes the stored key, stops all pollers, closes QR windows and shows Connect with "This computer's key no longer works. It may have been changed on another computer. Enter the current key."
  - `US-009-AC2` — (desktop) A 401 during an action (for example Start) leads to the same screen with no retry loop.
  - `US-009-AC3` — (relay) Open sittings are unaffected by a rotation.

#### US-010 · Settings: disconnect this computer

- **Description:** As a host lending a laptop, I want to remove the key from it so that the next user cannot open my workspace.
- **Acceptance criteria:**
  - `US-010-AC1` — (desktop) Disconnect this computer asks "Disconnect this computer? You'll need the workspace key to connect again. Classes, events and spreadsheets are not affected."; confirming deletes the stored key and the Home cache and shows Connect.
  - `US-010-AC2` — (desktop) Disconnect makes no relay call and works offline.

#### US-011 · A second workspace cannot be created

- **Description:** As the owner, I want the relay to hold one workspace only so that a stranger with the public app cannot create sheets in the NGO's Drive.
- **Acceptance criteria:**
  - `US-011-AC1` — (relay) POST /api/workspace when a workspace exists and the sent key's hash differs returns 409 WORKSPACE_EXISTS and changes nothing.
  - `US-011-AC2` — (relay) POST /api/workspace repeating the existing workspace's key returns 200 (idempotent retry).
  - `US-011-AC3` — (desktop) On 409 Connect shows "This server already has a workspace. Choose 'I have a key' and enter its key." and switches to the I have a key tab.
  - `US-011-AC4` — (relay) Each 409 WORKSPACE_EXISTS counts as a failed key attempt under SC-13; the 11th POST with a wrong key within the window returns 429 KEY_RATE_LIMITED.

### Area B · Home and item management

**Owns:** `/api/items` list, create, get, patch, delete; item code generator use; Home (B1), the create dialog, the More menu (rename, archive, delete) on item screens, Home cache.
**Depends on:** SC-1, SC-5, SC-9, SC-10, SC-15; area A auth; area K jobs (`create_spreadsheet`, `rename_spreadsheet` are queued here, executed there).

#### US-012 · Home lists classes and events with status

- **Description:** As a host, I want to see every class and event with whether it is open so that I can pick one quickly.
- **Acceptance criteria:**
  - `US-012-AC1` — (relay) GET /api/items returns non-deleted, non-archived items with `id, kind, name, code, status ("open"|"not_open"), sittingsCount, submissionsCount, questionCount, lastRunAt, spreadsheetUrl, spreadsheetState, createdAt` plus `archivedCount`, ordered open first, then `lastRunAt` newest first (never-run last), then `createdAt` newest first.
  - `US-012-AC2` — (relay) `submissionsCount` is the sum of the item's `sittings.submission_count` and is unaffected by purging (US-089).
  - `US-012-AC3` — (desktop) Each card shows the kind tag (CLASS on #146B3A, EVENT on #792619), status ("Open now" in #146B3A or "Not open" in #645C53), name, meta per SC-5 and the action "Open class" or "Open event".
  - `US-012-AC4` — (desktop) With the six B1 fixture items, the meta lines match the board exactly, e.g. "6 sittings held. 84 questions logged. Last run 25 Nov 2026."
  - `US-012-AC5` — (desktop) Filter pills All, Classes, Events filter the list; the selected pill is maroon.
  - `US-012-AC6` — (desktop) Empty workspace shows "No classes or events yet. Press New to make your first one."; an empty filter shows "No classes yet." or "No events yet."
  - `US-012-AC7` — (desktop) A name longer than two lines is clamped with an ellipsis and the full name is in the card's `title` attribute.

#### US-013 · Create a class or event

- **Description:** As a host, I want to create a class or event so that it gets its own QR code and spreadsheet.
- **Acceptance criteria:**
  - `US-013-AC1` — (desktop) New opens the B1 dialog with Class selected and the Name field focused.
  - `US-013-AC2` — (desktop) Create is disabled while the trimmed name is empty.
  - `US-013-AC3` — (relay) POST /api/items `{kind:"class", name:"Contracts 101, Tuesday evening"}` returns 201 with a code per SC-1, status `not_open`, and inserts one `create_spreadsheet` job.
  - `US-013-AC4` — (relay) A new event starts with form title equal to its name, empty description, no questions and form version 1.
  - `US-013-AC5` — (relay) If the generated code collides with any existing code, including deleted items' codes, generation retries up to 5 times; a stub generator returning an existing code first proves it.
  - `US-013-AC6` — (desktop) After creation a class opens its class screen and an event opens its builder; Home lists it.
  - `US-013-AC7` — (desktop) Create is disabled while the request is in flight; a double-click sends one request.
  - `US-013-AC8` — (desktop) Cancel or Esc closes the dialog without a request.
  - `US-013-AC9` — (relay) The item row and its `create_spreadsheet` job are written in one D1 batch; with a fault injected after the first statement, neither exists.

#### US-014 · Item names are validated

- **Description:** As a host, I want clear rules for names so that the Home list stays unambiguous.
- **Acceptance criteria:**
  - `US-014-AC1` — (relay) Names are cleaned per SC-7, newlines become spaces, and must be 1–80 code points; 81 returns 422 VALIDATION with field `name`.
  - `US-014-AC2` — (relay) A name equal, ignoring case, to another non-deleted item of the same kind (archived included) returns 409 NAME_TAKEN "A class with this name already exists." (or "An event…"); a class and an event may share a name.
  - `US-014-AC3` — (desktop) The Name field stops accepting input at 80 code points and shows a counter from 70.
  - `US-014-AC4` — (desktop) A 409 or 422 message shows under the field and the dialog stays open with the text.

#### US-015 · Rename a class or event

- **Description:** As a host, I want to rename an item so that a typo does not stay forever.
- **Acceptance criteria:**
  - `US-015-AC1` — (desktop) More › Rename turns the title into an input with Save and Cancel; Enter saves, Esc cancels.
  - `US-015-AC2` — (relay) PATCH `{name}` applies US-014 rules, keeps the code, is allowed while a session is open, and does not change the open sitting's `name_snapshot`.
  - `US-015-AC3` — (relay) A successful rename inserts one `rename_spreadsheet` job.
  - `US-015-AC4` — (desktop) Another laptop's Home shows the new name within one Home poll (10 s).

#### US-016 · Archive and unarchive

- **Description:** As a host, I want to archive old items so that Home stays short without losing anything.
- **Acceptance criteria:**
  - `US-016-AC1` — (desktop) More › Archive asks "Archive <name>? It disappears from Home. Its QR code shows 'Not open right now' until you unarchive it."; confirming sends PATCH `{archived:true}`.
  - `US-016-AC2` — (relay) Archiving an item with an open sitting returns 409 SESSION_OPEN; (desktop) Archive is disabled with "Stop the session first." while open.
  - `US-016-AC3` — (desktop) Home hides archived items and shows "Show archived (n)" under the list when n > 0; archived cards carry an ARCHIVED tag and an Unarchive action.
  - `US-016-AC4` — (relay) Start on an archived item returns 409 ITEM_ARCHIVED.
  - `US-016-AC5` — (relay) GET /api/public/items/<archived code> returns 200 with `open:false`.
  - `US-016-AC6` — (relay) PATCH `{archived:false}` restores the item with its sittings and counts.

#### US-017 · Delete a class or event

- **Description:** As a host, I want to delete an item so that its QR code stops working.
- **Acceptance criteria:**
  - `US-017-AC1` — (desktop) More › Delete asks "Delete <name>? Its QR code stops working for good. The spreadsheet stays in Google Drive." with a brick Delete button and Cancel.
  - `US-017-AC2` — (relay) DELETE sets `deleted_at` and returns 204; with an open sitting it returns 409 SESSION_OPEN.
  - `US-017-AC3` — (relay) GET /api/public/items/<deleted code> returns 404 NOT_FOUND; host GET /api/items/:id returns 404.
  - `US-017-AC4` — (relay) Queued sheet writes for the deleted item still flush.
  - `US-017-AC5` — (relay) After deletion the name may be reused by a new item of the same kind.

#### US-018 · Open an item from Home

- **Description:** As a host, I want a card to take me to the right screen so that I do not have to think about it.
- **Acceptance criteria:**
  - `US-018-AC1` — (desktop) A class card opens the class screen (B2).
  - `US-018-AC2` — (desktop) An event card opens Event live (B6) when open and the builder (B5) when not open.
  - `US-018-AC3` — (desktop) "All classes and events" on any item screen returns to Home.
  - `US-018-AC4` — (desktop) If the item returns 404 (deleted on another laptop), the app returns to Home and shows "That class or event was deleted on another computer."

#### US-019 · Home stays current across laptops

- **Description:** As a co-host, I want Home to update by itself so that I see sessions started elsewhere.
- **Acceptance criteria:**
  - `US-019-AC1` — (desktop) Home polls GET /api/items every 10 seconds per SC-10; with a fake timer, a status change returned by the second response is shown after 10 seconds.
  - `US-019-AC2` — (desktop) A failed poll keeps the current list on screen.
  - `US-019-AC3` — (desktop) After leaving Home, no further /api/items requests are made (request count stays flat over 30 fake seconds).

### Area C · Session control

**Owns:** `sittings` table writes, start and stop routes, auto-stop in the cron, tab-title choice, the open-sitting rule; Start/Stop button behaviour shared by B2 and B6.
**Depends on:** SC-3, SC-4, SC-6, SC-8, SC-9, SC-15; area K `ensure_tab` job (queued here).

#### US-020 · Start a class session

- **Description:** As a host, I want to start a session so that phones can send questions.
- **Acceptance criteria:**
  - `US-020-AC1` — (relay) POST start on a stopped class at the test clock creates a sitting with `started_at`, `tab_title` "1 Dec 2026", `name_snapshot` equal to the item name and `next_row` 2, returns 200 with the sitting, and the item's status becomes `open`.
  - `US-020-AC2` — (relay) Start inserts one `ensure_tab` job carrying the SC-8 class header.
  - `US-020-AC3` — (relay) Start on an already open class returns 200 with the existing sitting and creates nothing.
  - `US-020-AC4` — (desktop) Stopped: a green "Start session" button. While the request runs: "Starting…", disabled. Open: "Stop session" outlined in brick, status "Receiving questions" with a pulsing dot.
  - `US-020-AC5` — (desktop) If Start fails with no response, the button returns and the message "Couldn't start the session. Check the connection and try again." appears; the next poll shows the true state.
  - `US-020-AC6` — (relay) The sitting and its `ensure_tab` job are written in one D1 batch; with a fault injected after the first statement, neither exists.

#### US-021 · Start an event session

- **Description:** As a host, I want to start collecting feedback so that the form opens on phones.
- **Acceptance criteria:**
  - `US-021-AC1` — (relay) Start on an event with valid questions stores in the sitting a snapshot of the questions (ID, text, type, required, options, in order) and the form version, and queues `ensure_tab` with the SC-8 event header.
  - `US-021-AC2` — (relay) Start with zero questions returns 422 FORM_EMPTY "Add at least one question before starting."
  - `US-021-AC3` — (relay) Start with an empty question text, a choice question with no options, an empty option or duplicate options returns 422 FORM_INVALID with `detail.questionIndex` and `detail.rule`.
  - `US-021-AC4` — (desktop) "Start collecting responses" in the builder starts the session and opens Event live.
  - `US-021-AC5` — (desktop) FORM_EMPTY or FORM_INVALID shows the message next to the button and highlights the first invalid question.
  - `US-021-AC6` — (relay) Start on an already open event returns the existing sitting.

#### US-022 · Stop a session

- **Description:** As a host, I want to stop a session so that late scans see it is closed.
- **Acceptance criteria:**
  - `US-022-AC1` — (relay) POST stop sets `stopped_at` and `stop_reason` "host", returns 200, and status becomes `not_open`.
  - `US-022-AC2` — (relay) Stop on a stopped item returns 200 and changes nothing.
  - `US-022-AC3` — (relay) After Stop, public GET returns `open:false` and submissions return 409 SESSION_CLOSED.
  - `US-022-AC4` — (relay) Stop does not cancel queued sheet writes.
  - `US-022-AC5` — (desktop) While stopping the button reads "Stopping…"; afterwards the stopped banner from the board shows.

#### US-023 · Two laptops press Start or Stop together

- **Description:** As a co-host, I want simultaneous presses to be safe so that we never get two sittings.
- **Acceptance criteria:**
  - `US-023-AC1` — (relay) Two concurrent starts on a stopped item create exactly one sitting and both responses carry its ID (enforced by a partial unique index, US-091).
  - `US-023-AC2` — (relay) Interleaved start and stop requests never leave two open sittings or a sitting whose `stopped_at` precedes `started_at`.
  - `US-023-AC3` — (desktop) A Start that returns an already-open sitting shows the open state with that sitting's bubbles and no error.

#### US-024 · Sessions stop themselves after 12 hours

- **Description:** As the owner, I want forgotten sessions closed so that a QR left on a wall cannot collect spam for days.
- **Acceptance criteria:**
  - `US-024-AC1` — (relay) The cron run at `2026-12-01T23:30:30Z` stops a sitting started at the test clock with `stop_reason` "auto".
  - `US-024-AC2` — (relay) The cron run at `2026-12-01T23:29:00Z` leaves it open.
  - `US-024-AC3` — (relay) Submissions after auto-stop return 409 SESSION_CLOSED.
  - `US-024-AC4` — (desktop) A sitting stopped with reason "auto" shows the banner "This session stopped automatically after 12 hours."

#### US-025 · Each sitting gets a dated tab name

- **Description:** As the owner, I want one tab per sitting named by date so that the spreadsheet is easy to read.
- **Acceptance criteria:**
  - `US-025-AC1` — (relay) A first sitting started `2026-12-01T11:30:00Z` gets "1 Dec 2026".
  - `US-025-AC2` — (relay) The second and third sittings of the same item on the same SGT date get "1 Dec 2026 (2)" and "1 Dec 2026 (3)", counting auto-stopped sittings.
  - `US-025-AC3` — (relay) A sitting started `2026-12-01T16:30:00Z` gets "2 Dec 2026"; one started `2026-12-01T15:59:59Z` gets "1 Dec 2026".
  - `US-025-AC4` — (relay) Rows received after SGT midnight in a sitting started before it go to the same tab with the new date in the Date column.

#### US-026 · Laptop sleeps or app closes mid-session

- **Description:** As a host, I want the session to keep running if my laptop sleeps so that the audience is not cut off.
- **Acceptance criteria:**
  - `US-026-AC1` — (relay) A sitting with no host requests for 11 hours still accepts submissions.
  - `US-026-AC2` — (desktop) With a fake timer, pausing the poller for 30 minutes and resuming fetches with the saved cursor and renders every question received meanwhile, newest first, with no duplicates.
  - `US-026-AC3` — (desktop) Opening a class on any laptop while its sitting is open shows all of that sitting's visible questions.
  - `US-026-AC4` — [manual] With an open class session on the owner's Mac, close the lid for 5 minutes while a phone sends 3 questions; after wake all 3 bubbles appear within 5 seconds. Owner, QA pass.

### Area D · Class host screen (B2)

**Owns:** the class screen, `/api/items/:id/live` for classes, hide route.
**Depends on:** SC-3, SC-9, SC-10; areas C (start/stop), E (QR), K (spreadsheet URL), M (banners).

#### US-027 · Question bubbles, newest first

- **Description:** As a host, I want each question to appear as a bubble with the newest on top so that I can answer in order.
- **Acceptance criteria:**
  - `US-027-AC1` — (relay) GET live for a class returns, for the open sitting or else the most recent sitting, non-hidden questions with `seq` greater than `after`, in ascending `seq`, and `cursor` equal to the highest `seq` returned (or `after` when none).
  - `US-027-AC2` — (desktop) Bubbles render newest first; the newest has a 2 px #6B0A0C border and a "NEW" label; the others a 1 px #DDD0BB border; each shows the text and the time as "7:48 pm".
  - `US-027-AC3` — (desktop) When a poll returns 3 new questions, all 3 go on top in order and only the newest of them is highlighted.
  - `US-027-AC4` — (desktop) Text is rendered as text: `<b>hi</b>` shows those characters.
  - `US-027-AC5` — (desktop) A 300-character question with no spaces wraps inside a bubble of at most 400 px with no horizontal scroll.
  - `US-027-AC6` — (desktop) Open with no questions: "Waiting for the first question. Show the QR code so people can scan it." Never run: "No questions yet. Press Start session, then show the QR code."

#### US-028 · Questions-this-sitting counter

- **Description:** As a host, I want a count of questions so that I know how busy the room is.
- **Acceptance criteria:**
  - `US-028-AC1` — (relay) `live.count` equals the number of non-hidden submissions in the sitting.
  - `US-028-AC2` — (desktop) The counter shows `count` with "questions this sitting", or "question this sitting" when it is 1.
  - `US-028-AC3` — (desktop) After a new Start the counter shows 0 on every laptop within one poll.

#### US-029 · Fresh screen per sitting, stopped banner

- **Description:** As a host, I want each sitting to start clean so that last week's questions do not confuse anyone.
- **Acceptance criteria:**
  - `US-029-AC1` — (desktop) Pressing Start clears the bubbles before the first poll of the new sitting returns.
  - `US-029-AC2` — (desktop) The subtitle reads "Tue 1 Dec 2026. Started 7:30 pm. A fresh screen each sitting. Every question is also logged to this class's spreadsheet." with the sitting's values; never run: "Not started yet."
  - `US-029-AC3` — (desktop) When stopped, status "Stopped" in brick, the board's banner "Session stopped. Phones that scan the QR code see “Not open right now”. Questions already received stay here and in the spreadsheet." and the last sitting's bubbles remain.

#### US-030 · Hide a bubble

- **Description:** As a host, I want to hide a rude or spam question so that it leaves the projected screen.
- **Acceptance criteria:**
  - `US-030-AC1` — (desktop) Hovering or focusing a bubble shows a Hide button (aria-label "Hide this question").
  - `US-030-AC2` — (desktop) Hide asks "Hide this question from the screen? It stays in the spreadsheet."; confirming calls the hide route and removes the bubble.
  - `US-030-AC3` — (relay) Hide sets `hidden` on the submission; live responses include its ID in `hiddenIds` so other laptops remove it within one poll.
  - `US-030-AC4` — (relay) Hidden submissions are still written to the sheet.
  - `US-030-AC5` — (relay) Hiding an unknown ID, or one belonging to another item, returns 404.

#### US-031 · Open spreadsheet

- **Description:** As a host, I want one click to the sheet so that I can read the full log.
- **Acceptance criteria:**
  - `US-031-AC1` — (desktop) Open spreadsheet opens the item's `spreadsheetUrl` in the default browser through the Tauri opener plugin.
  - `US-031-AC2` — (desktop) With no URL yet it is disabled and reads "Spreadsheet being created…"; when Google needs reconnecting or the spreadsheet is missing it is disabled with the reason in a tooltip.
  - `US-031-AC3` — (desktop) Only URLs starting `https://docs.google.com/spreadsheets/` are opened; anything else is refused and logged.

#### US-032 · Class screen layout at real sizes

- **Description:** As a host on a small laptop, I want every control reachable so that I can run the session from any screen.
- **Acceptance criteria:**
  - `US-032-AC1` — (desktop) At 1024×640, 1280×800 and 1920×1080, the back link, Start/Stop, Show QR code, Open spreadsheet and More are visible without horizontal scrolling and the bubble list scrolls on its own.
  - `US-032-AC2` — (desktop) Tab order is back, Start/Stop, Show QR code, Open spreadsheet, More, then bubbles, with a visible focus ring.
  - `US-032-AC3` — (desktop) An automated accessibility scan (axe) of the screen reports no contrast or label violations.
  - `US-032-AC4` — [manual] The screen matches B2 by eye at 1280×800. Owner, QA pass.

### Area E · QR window and fullscreen (B3, B4, B7, B8)

**Owns:** `crates/display-logic`, Tauri display commands, the QR window and fullscreen views, the keep-awake assertion.
**Depends on:** SC-1, SC-9 (`/api/status` for `publicBaseUrl`); area C for open state (US-039).

#### US-033 · Show QR code window

- **Description:** As a host, I want the QR in its own small window so that I can drag it to the projector.
- **Acceptance criteria:**
  - `US-033-AC1` — (desktop) Show QR code opens a window labelled `qr-<itemId>`, 560×800 logical, minimum 400×560, resizable, titled "QR code, <name>", black background.
  - `US-033-AC2` — (desktop) Pressing Show QR code again focuses the existing window.
  - `US-033-AC3` — (desktop) The window shows "Scan to ask your questions" (class) or "Scan to share your feedback" (event) above the white QR tile; below it the name, the URL without `https://`, a Fullscreen button and "Shows on your extended display. If none is found, it fills this screen."
  - `US-033-AC4` — (desktop) The QR window stays open across Start and Stop, and closes when the item is deleted, on US-009 disconnect, and when the app quits.
  - `US-033-AC5` — (desktop) A rename updates the window title and name within one poll.

#### US-034 · QR content is permanent

- **Description:** As the owner, I want the QR to encode a stable address so that printed copies keep working.
- **Acceptance criteria:**
  - `US-034-AC1` — (desktop) Decoding the rendered QR yields exactly `<publicBaseUrl>/c/MN4K7Q` for the class fixture and `<publicBaseUrl>/f/RT8W3H` for the event fixture.
  - `US-034-AC2` — (desktop) The QR uses error correction M, a 4-module quiet zone, black modules on white.
  - `US-034-AC3` — (desktop) When `/api/status` returns a different `publicBaseUrl`, the next render uses it with the same path.
  - `US-034-AC4` — [manual] An iPhone and an Android phone open the right page from 3 m off a 1080p projector and from the 560×800 window at arm's length. Owner, QA pass.

#### US-035 · Fullscreen QR on the extended display

- **Description:** As a host, I want one button to put the QR full screen on the projector so that I do not have to fiddle with windows.
- **Acceptance criteria:**
  - `US-035-AC1` — (rust) `choose_target(monitors, main, qr)` returns a monitor other than `main`; prefers `qr` if it is not `main`; otherwise the largest by physical area; ties go to the lowest index. Tests cover 1, 2 and 3 monitors and mixed scale factors.
  - `US-035-AC2` — (rust) The strategy runner tries (a) `set_fullscreen_on_monitor` at the target's centre, (b) on macOS move then `set_simple_fullscreen`, (c) borderless cover, and accepts the first whose read-back monitor and size match the target within 2 physical px; tests use a fake window driver.
  - `US-035-AC3` — (desktop) Each attempt is logged as `fullscreen strategy=<a|b|c> result=<ok|mismatch> monitor=<name> size=<w>x<h> scale=<f>`.
  - `US-035-AC4` — (desktop) The fullscreen view is black with a white tile; QR side is the smaller of 60% of the screen height and 45% of its width; the headline is at least 5% of the screen height; text and button match B4/B8.
  - `US-035-AC5` — (desktop) If every strategy fails, the window stays windowed on the target and shows "Couldn't go fullscreen on this display. Drag this window to the display and maximise it." with the strategies tried.
  - `US-035-AC6` — [manual] macOS (owner's Mac with an HDMI TV or projector), "Displays have separate Spaces" on and then off: the QR fills the external display and the main window stays usable on the laptop. Owner, end of S1 and QA pass.
  - `US-035-AC7` — [manual] macOS with the external display at a different scale from the laptop: the right display is filled with no offset. Owner, end of S1.
  - `US-035-AC8` — [manual] Windows 10 and 11, extended mode, laptop at 125% or 150% and external at 100%: the external display is filled. Volunteer, before the first release is shared.

#### US-036 · Fullscreen with no extended display

- **Description:** As a host with only a laptop screen, I want Fullscreen to still work so that I can turn the laptop to face the room.
- **Acceptance criteria:**
  - `US-036-AC1` — (rust) With one monitor, `choose_target` returns that monitor.
  - `US-036-AC2` — (desktop) With one monitor (including mirrored or duplicate mode, which the OS reports as one), Fullscreen fills the screen the QR window is on, and Esc and the exit button work.
  - `US-036-AC3` — [manual] macOS mirrored mode: the fullscreen QR covers the shared picture and Esc returns. Owner, end of S1.

#### US-037 · Exit fullscreen

- **Description:** As a host, I want several ways out of fullscreen so that I am never stuck.
- **Acceptance criteria:**
  - `US-037-AC1` — (desktop) Esc in the fullscreen QR window exits.
  - `US-037-AC2` — (desktop) The "Exit fullscreen (Esc)" button exits.
  - `US-037-AC3` — (desktop) While fullscreen, the item screen in the main window shows "QR fullscreen on <display name> · Exit"; Exit works without focusing the QR window.
  - `US-037-AC4` — (rust) On exit the window returns to its prior position and size; if that monitor is gone it is centred on the main window's monitor at 560×800.
  - `US-037-AC5` — [manual] Closing the QR window while fullscreen on macOS leaves the menu bar and Dock visible again. Owner, end of S1.

#### US-038 · Display unplugged or changed while fullscreen

- **Description:** As a host, I want the QR to come back if the projector cable is pulled so that I can carry on.
- **Acceptance criteria:**
  - `US-038-AC1` — (rust) Given a sequence of monitor lists polled every 2 s in which the target disappears, the watcher issues exit-and-move-to-main within two polls.
  - `US-038-AC2` — (rust) Given a target whose size changes, the watcher re-runs the chosen strategy.
  - `US-038-AC3` — [manual] Pulling the HDMI cable during fullscreen on macOS brings the QR window back onto the laptop screen within 4 seconds and the app stays usable. Owner, end of S1.
  - `US-038-AC4` — [manual] The same on Windows. Volunteer, before the first release is shared.

#### US-039 · Keep the display awake during a session

- **Description:** As a host, I want the screens to stay on during a session so that the QR does not vanish mid-class.
- **Acceptance criteria:**
  - `US-039-AC1` — (desktop) With the keep-awake command mocked, the assertion is acquired when an open item's live screen or QR window is shown and released on Stop, on leaving the screen with no QR window open, and on quit.
  - `US-039-AC2` — [manual] On macOS, `pmset -g assertions` lists the app's display assertion during an open session and not after Stop. Owner, QA pass.

### Area F · Event builder (B5)

**Owns:** the builder screen, `PUT /api/items/:id/form`, `form_questions` writes.
**Depends on:** SC-6, SC-7, SC-9; area C (Start, lock).

#### US-040 · Edit form title and description

- **Description:** As a host, I want to set the form's title and description so that the audience knows what they are answering.
- **Acceptance criteria:**
  - `US-040-AC1` — (desktop) Title defaults to the event name, accepts up to 120 code points, and when emptied shows "Add a form title." and is not saved until filled.
  - `US-040-AC2` — (desktop) Description accepts up to 500 code points with a counter from 450.
  - `US-040-AC3` — (relay) PUT rejects a title over 120 or a description over 500 with 422 and leaves the form unchanged.

#### US-041 · Add, edit, delete and duplicate questions

- **Description:** As a host, I want to manage questions like in Google Forms so that I can build the form quickly.
- **Acceptance criteria:**
  - `US-041-AC1` — (desktop) Add question appends "Untitled question", type Short answer, not required, and selects it.
  - `US-041-AC2` — (desktop) Clicking a card selects it; only the selected card shows editors (type pills, options, Duplicate, Delete, Required); others show "n. text", an asterisk if required, the type and "k options" for choice types.
  - `US-041-AC3` — (desktop) Duplicate inserts a copy directly below with a new ID and selects it.
  - `US-041-AC4` — (desktop) Delete removes the question, selects the previous one (or the next if it was first) and shows "Question deleted. Undo" for 5 seconds; Undo restores it at the same position.
  - `US-041-AC5` — (desktop) With no questions the list shows "No questions yet. Add your first question."
  - `US-041-AC6` — (desktop) At 30 questions Add question and Duplicate are disabled with "Up to 30 questions."
  - `US-041-AC7` — (desktop) An empty question text shows "Add the question text." on the card; the draft still saves.

#### US-042 · Reorder questions

- **Description:** As a host, I want to change the order so that the form flows well.
- **Acceptance criteria:**
  - `US-042-AC1` — (desktop) Each card has a drag handle (aria-label "Drag to reorder"); the selected card also has Move up and Move down buttons.
  - `US-042-AC2` — (desktop) Moving renumbers immediately and the new order is saved.
  - `US-042-AC3` — (desktop) Move up is disabled on the first card and Move down on the last.

#### US-043 · Question types and options

- **Description:** As a host, I want the four question types so that I can ask the right kind of question.
- **Acceptance criteria:**
  - `US-043-AC1` — (desktop) Type pills read Short answer, Paragraph, Multiple choice, Checkboxes; switching to a choice type with no options adds "Option 1".
  - `US-043-AC2` — (desktop) Switching from a choice type to a text type and back restores the earlier options.
  - `US-043-AC3` — (desktop) "+ Add option" appends "Option n"; each option has a remove button (aria-label "Remove option"); at 20 options Add option is disabled.
  - `US-043-AC4` — (desktop) Duplicate option texts (trimmed, ignoring case) show "Each option must be different." on the card.
  - `US-043-AC5` — (desktop) Short and Paragraph show a disabled sample field "Short answer text" or "Long answer text".
  - `US-043-AC6` — (relay) PUT accepts drafts (empty texts, choice questions without options) but rejects more than 30 questions, more than 20 options, question text over 300 or option text over 100 code points with 422.

#### US-044 · Required toggle

- **Description:** As a host, I want to mark questions required so that I get the answers that matter.
- **Acceptance criteria:**
  - `US-044-AC1` — (desktop) The Required switch shows a green track when on and adds an asterisk to the card summary.
  - `US-044-AC2` — (relay) `required` is saved with the question and copied into the sitting snapshot at Start.

#### US-045 · Autosave and edit conflicts

- **Description:** As a host, I want changes saved as I type so that I never lose work, and I want to know if someone else changed the form.
- **Acceptance criteria:**
  - `US-045-AC1` — (desktop) Changes save 600 ms after the last edit; the header reads "Saving…" during a save, "All changes saved" after it and "Not saved yet. Retrying…" on failure.
  - `US-045-AC2` — (desktop) Typing "Ho" then "How" within 600 ms sends one PUT whose text is "How"; no request ever carries "Ho".
  - `US-045-AC3` — (relay) PUT with the current `version` returns 200 and `version + 1`; with an older version it returns 409 FORM_STALE with the current form in `detail`.
  - `US-045-AC4` — (desktop) On FORM_STALE the builder shows "These questions were changed on another computer. Your last change wasn't saved." with Load latest; editing is disabled until it is pressed.
  - `US-045-AC5` — (desktop) At most one PUT is in flight; edits made during it are sent afterwards with the new version.
  - `US-045-AC6` — (desktop) After a failed save the builder retries with SC-10 backoff while editing continues; leaving with unsaved changes asks "Changes not saved yet. Leave anyway?"
  - `US-045-AC7` — (relay) PUT replaces all questions in one D1 batch; with a fault injected after the first statement, the previous form is intact.

#### US-046 · Questions locked while open

- **Description:** As a host, I want the form frozen during a session so that every row in a tab matches its header.
- **Acceptance criteria:**
  - `US-046-AC1` — (relay) PUT while a sitting is open returns 409 SESSION_OPEN and changes nothing.
  - `US-046-AC2` — (desktop) The builder for an open event shows read-only cards, "Questions are locked while responses are being collected. Stop the session to edit them." and a "Go to live count" link; the Start button is hidden.
  - `US-046-AC3` — (desktop) On Event live, Edit questions is disabled while open with the tooltip "Stop the session to edit questions." and opens the builder when stopped.
  - `US-046-AC4` — (desktop) If a save returns SESSION_OPEN because another laptop started the session, the builder switches to the locked view with "Your last change wasn't saved because the session started."

#### US-047 · Questions persist between sittings

- **Description:** As a host running a yearly event, I want last time's questions kept so that I only tweak them.
- **Acceptance criteria:**
  - `US-047-AC1` — (relay) Questions remain after Stop and are snapshotted again at the next Start.
  - `US-047-AC2` — (desktop) With at least one past sitting the intro reads "These questions were kept from the last time you ran this event. Edit or delete any of them. Each question becomes a column in this event's spreadsheet."; otherwise "Add the questions people will answer. Each question becomes a column in this event's spreadsheet."
  - `US-047-AC3` — (relay) Editing questions after a sitting does not change that sitting's snapshot or tab header.

### Area G · Event live (B6)

**Owns:** the event live screen; live route fields for events.
**Depends on:** SC-3, SC-9, SC-10; areas C, E, F (Edit questions), K, M.

#### US-048 · Respondent count with +N badge

- **Description:** As a host, I want a big count that ticks up so that I can see feedback arriving without seeing the answers.
- **Acceptance criteria:**
  - `US-048-AC1` — (relay) `live.count` for an event is the number of submissions in the open or most recent sitting.
  - `US-048-AC2` — (desktop) When `count` rises by N between polls, a "+N" badge animates for 1.2 seconds; there is no badge on the first load of the screen.
  - `US-048-AC3` — (desktop) The label reads "respondents so far", or "respondent so far" when the count is 1.
  - `US-048-AC4` — (desktop) With reduced motion requested by the OS, the badge appears and disappears without movement.
  - `US-048-AC5` — (desktop) A new sitting shows 0.

#### US-049 · Latest response time, answers hidden

- **Description:** As a host, I want to know when the last response came in without seeing it so that answers stay private to the sheet.
- **Acceptance criteria:**
  - `US-049-AC1` — (desktop) "Latest response at 7:48 pm" shows `lastAt`; it is hidden while the count is 0.
  - `US-049-AC2` — (relay) The live response for an event contains no answer content in any field.
  - `US-049-AC3` — (desktop) The subtitle reads "Tue 1 Dec 2026. Started 7:30 pm. Answers go straight to this event's spreadsheet and are not shown here."

#### US-050 · Event live stopped state and navigation

- **Description:** As a host, I want the event screen to behave like the class screen so that I learn it once.
- **Acceptance criteria:**
  - `US-050-AC1` — (desktop) Open status reads "Collecting responses"; Start and Stop behave as US-020-AC4 and US-022-AC5.
  - `US-050-AC2` — (desktop) When stopped, the board's banner "Session stopped. Phones that scan the QR code see “Not open right now”. Responses already received stay in the spreadsheet." shows and the last count remains.
  - `US-050-AC3` — (desktop) Buttons: Show QR code (area E), Edit questions (US-046-AC3), Open spreadsheet (US-031 rules).
  - `US-050-AC4` — (desktop) At 1024×640, 1280×800 and 1920×1080 every control is visible without horizontal scrolling.

### Area H · Phone, class (B9, B10, B13, B16)

**Owns:** the audience app's class pages, draft storage, device ID.
**Depends on:** SC-1, SC-7, SC-9, SC-13; public routes built in area C/L sessions.

#### US-051 · Phone: ask a question

- **Description:** As an audience member, I want to type and send a question so that the host can see it.
- **Acceptance criteria:**
  - `US-051-AC1` — (phone) `/c/MN4K7Q` loads the audience app, which calls the public item route; when open it shows B9: "Class Q&A", the class name, "Ask your question. The host sees it right away. No name needed.", label "Your question", placeholder "Type here", hint "Keep it to one question.", counter "0 / 300" and "Send question".
  - `US-051-AC2` — (phone) Send question is disabled until the text has a non-space character.
  - `US-051-AC3` — (phone) Send posts `{submissionId, sittingId, text}` with an `X-Device-Id` header; `submissionId` is created when composing starts and kept for every retry of that question.
  - `US-051-AC4` — (phone) While sending the button reads "Sending…" and is disabled; a double tap sends one request.
  - `US-051-AC5` — (phone) A 201 or 200 shows B10.
  - `US-051-AC6` — (phone) The text area's font size is at least 16 px and it is labelled for screen readers.

#### US-052 · Phone: 300-character limit while typing

- **Description:** As an audience member, I want to see how much I can still type so that my question is not cut off unexpectedly.
- **Acceptance criteria:**
  - `US-052-AC1` — (phone) The counter updates on every input and counts code points per SC-7: "👍" counts as 1.
  - `US-052-AC2` — (phone) At 300, further typing has no effect; pasting 500 characters keeps the first 300 and shows "Trimmed to 300 characters."
  - `US-052-AC3` — (phone) The counter turns brick from 280.
  - `US-052-AC4` — (phone) During IME composition (for example pinyin) the text is not cut; the limit applies at composition end.

#### US-053 · Phone: question sent

- **Description:** As an audience member, I want a clear confirmation so that I know it worked.
- **Acceptance criteria:**
  - `US-053-AC1` — (phone) B10 shows "Question sent", "The host can see it now. Your question stays anonymous." and "Ask another question".
  - `US-053-AC2` — (phone) Ask another question shows an empty box, "0 / 300" and a new `submissionId`.
  - `US-053-AC3` — (phone) The browser back button after sending does not resend.
  - `US-053-AC4` — (phone) The saved draft is cleared on success.

#### US-054 · Phone: class not open

- **Description:** As an audience member who scanned too early or too late, I want to know the class is not taking questions so that I do not wait for nothing.
- **Acceptance criteria:**
  - `US-054-AC1` — (phone) `open:false` shows B13: "Not open right now", the class name and "The host has not started this session yet, or it has ended. Ask the host to open it, then scan again."
  - `US-054-AC2` — (phone) A Send that returns 409 SESSION_CLOSED shows B13 and keeps the draft in session storage; reloading after the host starts again puts the draft back in the box.

#### US-055 · Phone: send failed, text kept

- **Description:** As an audience member on bad Wi-Fi, I want my question kept when sending fails so that I can try again.
- **Acceptance criteria:**
  - `US-055-AC1` — (phone) A network error or a 10-second timeout shows B16: "Not sent.", "No connection. Your question is still here. Tap Send again when you are back online.", the text, the counter and "Send again".
  - `US-055-AC2` — (phone, relay) If the first attempt reached the relay but its response was lost, Send again with the same `submissionId` gets 200 and exactly one submission exists (end-to-end test).
  - `US-055-AC3` — (phone) The draft is saved to session storage 300 ms after each change; reloading the page restores text and counter.
  - `US-055-AC4` — (phone) A 429 shows "You're sending a lot. Wait a minute, then tap Send again." and keeps the text.
  - `US-055-AC5` — (phone) A 422 shows the relay's message and keeps the text.
  - `US-055-AC6` — (phone) A 5xx shows B16 with the technical line "Error: server returned <status>".

### Area I · Phone, event (B11, B12, B14, B18)

**Owns:** the audience app's event pages.
**Depends on:** SC-6, SC-7, SC-9, SC-13.

#### US-056 · Phone: feedback form

- **Description:** As an audience member, I want a simple form so that I can give feedback in a minute.
- **Acceptance criteria:**
  - `US-056-AC1` — (phone) `/f/RT8W3H` when open shows B11: "Event feedback", the form title, description, "* Required" and the questions in order: radio group for multiple choice, checkboxes, a text area for paragraph and an input for short answer; required questions show an asterisk; multiple choice shows "Pick one answer."
  - `US-056-AC2` — (phone) Each choice group is a fieldset with a legend; each input has a label.
  - `US-056-AC3` — (phone) Short answers stop at 300 and paragraphs at 2000 code points with the US-052 behaviour; a counter appears from 80% of the limit.
  - `US-056-AC4` — (phone) Submit posts `{submissionId, sittingId, answers}` where `answers` maps question ID to a string (text and multiple choice) or an array of option texts (checkboxes).

#### US-057 · Phone: required answers

- **Description:** As an audience member, I want to be told what I missed so that my submission goes through.
- **Acceptance criteria:**
  - `US-057-AC1` — (phone) Submit with a required question unanswered sends nothing, shows "This question is required." under each missing one and "Answer the required question above." (or "questions" for more than one) by the button, and scrolls to the first.
  - `US-057-AC2` — (phone) Whitespace-only text counts as unanswered.
  - `US-057-AC3` — (phone) A required checkbox question needs at least one tick.
  - `US-057-AC4` — (phone) A question's error disappears as soon as it is answered.

#### US-058 · Phone: thank you

- **Description:** As an audience member, I want a thank-you so that I know my feedback counted.
- **Acceptance criteria:**
  - `US-058-AC1` — (phone) Success shows B12: "Thank you", "Your feedback for <title> has been recorded." and "You can close this page."
  - `US-058-AC2` — (phone) Revisiting the same code during the same sitting shows B12 with "You already shared feedback for this session." and a "Send another response" link that opens an empty form.
  - `US-058-AC3` — (phone) In a later sitting the empty form shows.

#### US-059 · Phone: event not open

- **Description:** As an audience member, I want to know the form is closed so that I am not confused.
- **Acceptance criteria:**
  - `US-059-AC1` — (phone) `open:false` shows B14: "Not open right now", the event name and "This feedback form is not collecting responses right now. Ask the host to open it, then scan again."
  - `US-059-AC2` — (phone) A Submit that returns SESSION_CLOSED shows B14 and keeps the answers in session storage; when the form is open again, answers are restored for questions with the same ID and type.

#### US-060 · Phone: submit failed, answers kept

- **Description:** As an audience member on bad signal, I want my answers kept so that I do not retype them.
- **Acceptance criteria:**
  - `US-060-AC1` — (phone) A network error or 10-second timeout shows B18: the banner "Not submitted." and "No connection. Your answers are still here. Tap Submit again when you are back online.", the answers intact and "Submit again".
  - `US-060-AC2` — (phone, relay) Submit again reuses the `submissionId`; if the first attempt landed, the relay returns 200 and one row exists.
  - `US-060-AC3` — (phone) Answers are saved to session storage on change and restored on reload.
  - `US-060-AC4` — (phone) 429 and 5xx behave as US-055-AC4 and US-055-AC6 with "Submit again".

#### US-061 · Phone: form changed since loaded

- **Description:** As an audience member whose form was changed by the host, I want to load the new one so that my answers match the questions.
- **Acceptance criteria:**
  - `US-061-AC1` — (relay) For an event, a submission whose `sittingId` differs from the open sitting returns 409 FORM_CHANGED; for a class, the text is accepted into the open sitting whatever `sittingId` says.
  - `US-061-AC2` — (phone) FORM_CHANGED shows "This form was updated. Load the new version to continue." with "Load new version"; loading keeps answers for questions with the same ID and type and clears the rest.

### Area J · Phone, shared states (B15, B17)

**Owns:** the audience app shell, routing, error pages, fonts, page metadata.
**Depends on:** SC-1, SC-9.

#### US-062 · Phone: can't reach the server

- **Description:** As an audience member, I want to know when the problem is the connection so that I can fix it or tell the host.
- **Acceptance criteria:**
  - `US-062-AC1` — (phone) If the public item request fails (network, 10-second timeout or 5xx), B15 shows "Can't reach the server", "Check your phone's Wi-Fi or mobile data, then try again. If other pages load fine, the host's session may be down. Tell the host.", "Try again" and a technical line "Error: no response from <host>" or "Error: server returned <status>".
  - `US-062-AC2` — (phone) Try again repeats the request and shows the correct page on success.

#### US-063 · Phone: QR link invalid

- **Description:** As an audience member with a wrong or old link, I want a clear message so that I scan the right code.
- **Acceptance criteria:**
  - `US-063-AC1` — (phone) An unknown or deleted code, a malformed code (`/c/abc`), an unknown path (`/x/MN4K7Q`) or `/` shows B17: "This code doesn't work", "The link in this QR code isn't valid, or it has been changed. Ask the host to show the code again, then scan it from the host's screen." and "Real codes open a page on <host>".
  - `US-063-AC2` — (phone) `/c/<event code>` replaces the address with `/f/<code>` and shows the event, and the reverse for classes.
  - `US-063-AC3` — (phone) A lowercase code (`/c/mn4k7q`) works.

#### US-064 · Phone pages on real phones and sizes

- **Description:** As an audience member with any recent phone, I want the page to just work so that I am not left out.
- **Acceptance criteria:**
  - `US-064-AC1` — (phone) Every phone state renders without horizontal scrolling at 320×568, 390×844, 430×932 and 844×390.
  - `US-064-AC2` — (phone) Every button and choice target is at least 44 px tall.
  - `US-064-AC3` — (phone) Loading any page makes no request to any host other than the relay (fonts are self-hosted).
  - `US-064-AC4` — (phone) No text starting "Preview:" appears in any state.
  - `US-064-AC5` — (phone) With JavaScript off the page shows "This page needs JavaScript turned on."
  - `US-064-AC6` — (phone) An automated accessibility scan (axe) of every state reports no contrast or label violations.
  - `US-064-AC7` — (phone) `<html lang="en">`; the title is "Class Q&A, <name>" or "Event feedback, <title>".
  - `US-064-AC8` — [manual] The class and event flows work on the oldest iPhone and the oldest Android phone the owner can borrow; the OS and browser versions are recorded. Owner, QA pass.

### Area K · Google Sheets logging

**Owns:** `SheetsDriver` (SC-12) with real and fake drivers, `sheet_jobs`, the flush and retry engine, `google_state`, the cron's Google work, the dev inspect surface.
**Depends on:** SC-3, SC-4, SC-8, SC-11, SC-12, SC-15; jobs queued by areas B and C; submissions created by area L/C routes.

#### US-065 · One spreadsheet per item

- **Description:** As the owner, I want each class and event to get its own spreadsheet so that data stays organised.
- **Acceptance criteria:**
  - `US-065-AC1` — (relay) A `create_spreadsheet` job calls `ensureFolder(DRIVE_FOLDER_NAME)` (folder ID cached in `kv`) and `createSpreadsheet(<item name>, folderId)`, then stores the spreadsheet ID and URL on the item.
  - `US-065-AC2` — (relay) A second item reuses the cached folder ID.
  - `US-065-AC3` — (relay) While creation keeps failing, the item stays usable: sessions start and submissions queue.
  - `US-065-AC4` — (relay) If the item already has a spreadsheet ID, the job finishes without calling `createSpreadsheet`.

#### US-066 · New tab with header at Start

- **Description:** As the owner, I want a tab per sitting with headers so that each sitting reads on its own.
- **Acceptance criteria:**
  - `US-066-AC1` — (relay) An `ensure_tab` job calls `ensureTab(spreadsheetId, tab_title, header)` and stores the returned `sheetId` and actual title on the sitting.
  - `US-066-AC2` — (relay) `ensure_tab` waits until the item's spreadsheet exists.
  - `US-066-AC3` — (relay) Re-running `ensure_tab` for a sitting that already has a `sheetId` creates no second tab.
  - `US-066-AC4` — (relay) If a tab with the wanted title already exists in the spreadsheet and the sitting has no `sheetId`, the fake and real drivers both use the next free "(n)" title.
  - `US-066-AC5` — (relay) Row 1 holds the header and is frozen.

#### US-067 · Class rows

- **Description:** As the owner, I want every class question as a row so that I have the full log.
- **Acceptance criteria:**
  - `US-067-AC1` — (relay) A question "Is silence acceptance?" received `2026-12-01T11:48:05Z` in the class fixture becomes `["1 Dec 2026", "7:48:05 pm", "Contracts 101, Tuesday evening", "Is silence acceptance?"]` at its row number.
  - `US-067-AC2` — (relay) Row numbers are allocated in the same D1 batch as the submission insert: first row 2, then 3, with no gaps or repeats under 20 concurrent submissions.
  - `US-067-AC3` — (relay) Hidden questions are written like any other.
  - `US-067-AC4` — (relay) A repeated `submissionId` allocates no row number and changes neither `next_row` nor `submission_count`; the following new submission gets the next consecutive row.

#### US-068 · Event rows

- **Description:** As the owner, I want every response as one row with a column per question so that I can analyse it.
- **Acceptance criteria:**
  - `US-068-AC1` — (relay) Answers are placed in the sitting snapshot's column order; checkbox answers `["Silent auction","Dinner"]` become "Dinner, Silent auction" when the options are ordered Dinner, Performance, Silent auction.
  - `US-068-AC2` — (relay) Unanswered optional questions become "".
  - `US-068-AC3` — (relay) Editing the form after Start does not change the rows of that sitting.

#### US-069 · Queue and retry so no answer is lost

- **Description:** As the owner, I want the relay to keep and retry every accepted answer so that a Google outage never loses data.
- **Acceptance criteria:**
  - `US-069-AC1` — (relay) An accepted submission has `sheet_status` "pending"; a flush starts in the background (`waitUntil`); on success it becomes "written" with `written_at`.
  - `US-069-AC2` — (relay) Only one flush per item runs at a time (lease `flush_lease_until`, 30 s); a second flush that finds the lease held exits without calling Google.
  - `US-069-AC3` — (relay) A flush writes up to 200 pending rows of a sitting in one `writeRows` call: 40 submissions arriving within 2 seconds cause at most 3 `writeRows` calls on the fake driver.
  - `US-069-AC4` — (relay) On a `rate` or `transient` error, rows stay pending, `attempts` rises by 1 and `next_attempt_at` becomes now + min(15 s × 2^(attempts − 1), 30 min); the every-minute cron retries due items.
  - `US-069-AC5` — (relay) Replaying an already-written batch leaves the fake sheet's cells identical (writes target fixed row numbers).
  - `US-069-AC6` — (relay) Fault drill: the fake driver fails every write for 10 minutes of clock time while 40 submissions are accepted; after recovery all 40 rows exist exactly once, in row order.
  - `US-069-AC7` — (relay) `pendingWrites` in `/api/status` and live equals the count of pending submissions plus pending jobs (workspace-wide in status, item-only in live).
  - `US-069-AC8` — (relay) Each cron run handles at most 10 items, oldest due first, so it stays within the free plan's 50 outbound requests per invocation.

#### US-070 · Google access stops working

- **Description:** As the owner, I want a revoked or expired token detected and survived so that I can fix it without losing answers.
- **Acceptance criteria:**
  - `US-070-AC1` — (relay) An `auth` error sets `google_state.state` to "needs_reconnect" with `last_error`; flushing pauses except one `refreshToken` probe every 10 minutes.
  - `US-070-AC2` — (relay) Submissions are still accepted and queued while state is "needs_reconnect".
  - `US-070-AC3` — (relay) When a probe succeeds the state returns to "ok" and queued rows flush on the next cron.
  - `US-070-AC4` — (relay) `google.state` is one of "ok", "degraded" (a flush failed and rows have been pending more than 60 s), "needs_reconnect" or "fake"; `lastError` never contains a token or secret.

#### US-071 · Tab or spreadsheet changed by hand

- **Description:** As the owner, I want the relay to cope when someone edits the spreadsheet so that one manual change does not jam the queue.
- **Acceptance criteria:**
  - `US-071-AC1` — (relay) If a write fails with `tab_missing` and `findTabTitle(sheetId)` returns a new title, the stored title is updated and the write retried once.
  - `US-071-AC2` — (relay) If the tab is gone, `ensureTab` recreates it with the stored title and header, and pending rows are written at their row numbers.
  - `US-071-AC3` — (relay) If the spreadsheet is gone or inaccessible (`not_found`), the item's `spreadsheet_state` becomes "missing", its jobs pause, its rows stay queued and other items keep flushing.

#### US-072 · Rename follows to the spreadsheet

- **Description:** As the owner, I want the spreadsheet title to follow the item's name so that Drive matches the app.
- **Acceptance criteria:**
  - `US-072-AC1` — (relay) A `rename_spreadsheet` job calls `renameSpreadsheet(id, <current name>)` with retries as US-069-AC4.
  - `US-072-AC2` — (relay) If the spreadsheet does not exist yet, the job completes and creation later uses the current name.

#### US-073 · Fake Google driver for the build

- **Description:** As the owner, I want the whole build to run without Google credentials so that development is not blocked on setup.
- **Acceptance criteria:**
  - `US-073-AC1` — (relay) `GOOGLE_DRIVER=fake` selects a driver that stores folders, spreadsheets, tabs and cells in D1 table `fake_sheets`.
  - `US-073-AC2` — (relay) A contract test runs the same scenario (create, tab, write 3 rows, rename) through the fake driver and through the real driver with a stub `fetch`; their recorded operations (method, spreadsheet, range, values) are equal after normalising IDs.
  - `US-073-AC3` — (relay) The real driver, against a stub `fetch`, sends `POST https://oauth2.googleapis.com/token` with `grant_type=refresh_token`, a Bearer header on Google calls and `valueInputOption=RAW`; it maps 400/401 `invalid_grant` to `auth`, 429 to `rate`, 404 to `not_found`, 400 "Unable to parse range" to `tab_missing`, 5xx and network errors to `transient`.
  - `US-073-AC4` — (relay) `GET /__dev/sheets` and `POST /__dev/sheets/faults` respond only when `ENVIRONMENT=development` and `GOOGLE_DRIVER=fake`; the other three combinations return 404 (all four tested); responses carry `X-Dev-Surface: fake-google`.

### Area L · Abuse protection

**Owns:** public routes `GET /api/public/items/:code` and `POST …/submissions`, validation, `rate_counters`.
**Depends on:** SC-6, SC-7, SC-9, SC-13, SC-15; area C (open sitting), area K (row queue).

#### US-074 · Server-side input validation

- **Description:** As the owner, I want the relay to reject bad input whatever the phone page does so that the sheet stays clean.
- **Acceptance criteria:**
  - `US-074-AC1` — (relay) Class text is cleaned per SC-7; empty after cleaning returns 422; 300 code points is accepted; 301 returns 422 with `detail {field:"text", rule:"max", limit:300}`.
  - `US-074-AC2` — (relay) Event answers return 422 for: an unknown question ID; a multiple-choice value not among the options; a checkbox value not among the options; a missing required answer; a short answer over 300 or paragraph over 2000; a value of the wrong JSON type.
  - `US-074-AC3` — (relay) A `submissionId` that is not 32 lowercase hex characters returns 422.
  - `US-074-AC4` — (relay) A body over the SC-13 size returns 413 before JSON parsing.
  - `US-074-AC5` — (relay) A body that is not JSON returns 422.

#### US-075 · Rate limits on public endpoints

- **Description:** As the owner, I want limits that stop floods but let a full room on one Wi-Fi through.
- **Acceptance criteria:**
  - `US-075-AC1` — (relay) For each SC-13 row, with a fixed clock, request n is accepted and n+1 within the window returns 429 with `retryAfter`.
  - `US-075-AC2` — (relay) Requests are accepted again once the window has passed.
  - `US-075-AC3` — (relay) A rate-limited submission creates no row.
  - `US-075-AC4` — (relay) `rate_counters` keys contain only hashes; a test asserts the client address string appears nowhere in the table.
  - `US-075-AC5` — (relay) Counters older than 24 hours are deleted by the cron.
  - `US-075-AC6` — (relay) 40 different device IDs from one address, one question each within 60 seconds, are all accepted.

#### US-076 · Audience text is never run as a formula or markup

- **Description:** As the owner, I want audience text treated as plain text everywhere so that nobody can inject formulas or scripts.
- **Acceptance criteria:**
  - `US-076-AC1` — (relay) The text `=IMPORTXML("http://x","//a")` reaches the fake sheet unchanged, and the real driver's request for it uses `valueInputOption=RAW`.
  - `US-076-AC2` — (desktop) A bubble with `<img src=x onerror=alert(1)>` renders the characters and creates no element.
  - `US-076-AC3` — (ci) A lint rule fails the build on `dangerouslySetInnerHTML` or `innerHTML` in `apps/desktop/src` and the audience app.

### Area M · Host degraded states (gap)

**Owns:** the banner component, Settings › Status, Home cache.
**Depends on:** SC-9, SC-10; `/api/status` and live fields from areas K and C.

#### US-077 · Host: relay unreachable

- **Description:** As a host, I want to know when the app cannot reach the server so that I do not think the room is silent.
- **Acceptance criteria:**
  - `US-077-AC1` — (desktop) After a failed poll, a brick banner shows "Can't reach the server. Retrying… Last updated 7:48 pm." (the laptop's clock at the last successful poll, shown in SGT) with a Details toggle revealing "Error: <reason> from <relay host>".
  - `US-077-AC2` — (desktop) The last data stays; Start, Stop, Create, Rename, Archive, Delete and Rotate key are disabled with "Needs a connection to the server."
  - `US-077-AC3` — (desktop) On the next successful poll the banner disappears and data refreshes.
  - `US-077-AC4` — (desktop) With a fake timer, retries happen after 2, 4, 8, 15 and 15 seconds.

#### US-078 · Host: Google writes failing

- **Description:** As a host, I want to know when the sheet is behind so that I am not alarmed by an empty spreadsheet.
- **Acceptance criteria:**
  - `US-078-AC1` — (desktop) State "degraded": amber banner "Google Sheets isn't accepting answers right now. {n} answers are saved on the server and will be written automatically."
  - `US-078-AC2` — (desktop) State "needs_reconnect": amber banner "Google access has stopped working. {n} answers are saved on the server. Ask the app owner to reconnect Google (setup guide, part F)."
  - `US-078-AC3` — (desktop) An item whose spreadsheet is missing shows on its screen "This spreadsheet can't be found in Google Drive. New answers are saved on the server."
  - `US-078-AC4` — (desktop) Settings › Status shows Server (Connected / Can't reach), Google (Working / Not accepting answers / Needs reconnecting / Test mode, no Google), waiting writes and the last successful write time.
  - `US-078-AC5` — (desktop) The Google banner disappears when state is "ok" and `pendingWrites` is 0.

#### US-079 · Host: launch while offline

- **Description:** As a host in a room with no Wi-Fi yet, I want to see my list so that I know the app works.
- **Acceptance criteria:**
  - `US-079-AC1` — (desktop) Each successful Home load saves the item list (no key, no URLs) to localStorage.
  - `US-079-AC2` — (desktop) Launching offline shows the cached list with "Status unknown" tags and the US-077 banner.
  - `US-079-AC3` — (desktop) Opening an item offline shows its cached name and the unreachable state; no bubbles are cached.
  - `US-079-AC4` — (desktop) The cache is cleared on Disconnect and on a 401.

### Area N · Platform, release and relay housekeeping

**Owns:** scaffold, shared package, CI, release workflow, updater, installers, INSTALL.md, the D1 migration, config guard, purge and keep-alive jobs, runtime contracts.
**Depends on:** SC-3, SC-11, SC-14, SC-15.

#### US-080 · Install on macOS without a certificate

- **Description:** As a host with a Mac, I want to install the app from GitHub so that I can run sessions.
- **Acceptance criteria:**
  - `US-080-AC1` — (ci) The release workflow file contains a macOS universal build step followed by a `codesign -dv` check that fails unless it reports `Signature=adhoc` (workflow test); the Test build workflow (US-093-AC6) contains the same check.
  - `US-080-AC2` — (ci) `tauri.conf.json` sets `bundle.macOS.minimumSystemVersion` to "12.0" and `signingIdentity` to "-" (config test).
  - `US-080-AC3` — (ci) INSTALL.md exists with macOS and Windows install, update and uninstall steps, each marked "verified on <OS version>, <date>" or "unverified".
  - `US-080-AC4` — [manual] On a Mac that never had the app: download the `.dmg`, drag to Applications, the first open is blocked, System Settings › Privacy & Security › Open Anyway allows it, and the app opens Connect. Record the macOS version and the exact wording in INSTALL.md. Owner, first release.
  - `US-080-AC5` — [manual] The owner runs the Test build workflow once; its macOS job's `codesign -dv` step passes. Owner, end of S10.

#### US-081 · Install on Windows without a certificate

- **Description:** As a host with a Windows laptop, I want to install the app without admin rights so that volunteers can use their own PCs.
- **Acceptance criteria:**
  - `US-081-AC1` — (ci) The Windows bundle is NSIS with `installMode` "currentUser" and the WebView2 bootstrapper embedded (config test).
  - `US-081-AC2` — [manual] On Windows 10 and 11: SmartScreen shows a warning; "More info" then "Run anyway" starts the installer with no admin prompt; the app opens Connect. Record wording in INSTALL.md. Volunteer, before the first release is shared.

#### US-082 · App updates keep the connection

- **Description:** As a host, I want updates that do not disconnect me so that I never need the key again after updating.
- **Acceptance criteria:**
  - `US-082-AC1` — (desktop) The updater plugin is configured with the `latest.json` endpoint and public key (config test) and checks at launch and every 6 hours.
  - `US-082-AC2` — (desktop) An available update shows the Home banner "Version {v} is ready. Restart to update." with Restart now and Later; nothing installs without a click.
  - `US-082-AC3` — (desktop) Restart now is disabled with "Finish or leave the live screen first." while a live screen or fullscreen QR is open.
  - `US-082-AC4` — (desktop) A signature or download failure shows "The update couldn't be installed. You can keep using this version." with a technical line; the app carries on.
  - `US-082-AC5` — (desktop) Settings › App shows the version and Check for updates, which reports "You're up to date." or shows the banner.
  - `US-082-AC6` — (ci) A test asserts the version in `apps/desktop/package.json`, the resolved `tauri.conf.json` version and `Cargo.toml` are equal and match `MAJOR.MINOR.PATCH`.
  - `US-082-AC7` — [manual] Updating 1.0.0 to 1.0.1 on the owner's Mac restarts on 1.0.1 still connected; if macOS asks for the login password to read the key, "Always Allow" works; record what appeared. Owner, second release.
  - `US-082-AC8` — [manual] The same on Windows. Volunteer, second release.

#### US-083 · Uninstall

- **Description:** As a host, I want to remove the app cleanly so that a borrowed laptop is left as it was.
- **Acceptance criteria:**
  - `US-083-AC1` — (ci) INSTALL.md explains uninstalling on each OS, that the key stays in Keychain or Credential Manager unless "Disconnect this computer" is used first, and how to delete that entry by hand.
  - `US-083-AC2` — [manual] Uninstalling and reinstalling on the owner's Mac without Disconnect opens Home already connected. Owner, first release.

#### US-084 · Desktop runtime contract

- **Description:** As the owner, I want proof the app works in the webviews it ships in so that a library that only works in Chrome is caught early.
- **Acceptance criteria:**
  - `US-084-AC1` — (ci) The desktop UI Playwright suite runs against the production build (`vite build` then preview) with mocked Tauri IPC in both WebKit and Chromium projects.
  - `US-084-AC2` — (ci) An API-compatibility scan of the desktop build with browserslist `safari >= 15.0, edge >= 120` passes, and was shown failing once by adding `structuredClone`.
  - `US-084-AC3` — (ci) The app's Content Security Policy from `tauri.conf.json` is applied to the Playwright preview server; a CSP violation fails the run.
  - `US-084-AC4` — [manual] Per release: install the built app and run Connect, Home, class Start, QR fullscreen and Stop. Owner on Mac, volunteer on Windows; results in MANUAL-CHECKS.md.

#### US-085 · Phone runtime contract

- **Description:** As the owner, I want proof the phone pages work on old phones so that nobody in the room is left out.
- **Acceptance criteria:**
  - `US-085-AC1` — (ci) An API-compatibility scan of the audience build with browserslist `ios_saf >= 15.0, and_chr >= 109, chrome >= 109` passes, and was shown failing once each for `crypto.randomUUID`, `structuredClone`, `Array.prototype.at` and `Object.hasOwn`.
  - `US-085-AC2` — (ci) The audience Vite build target is `["safari15", "chrome109"]` (config test).
  - `US-085-AC3` — (ci) The audience Playwright suite runs in WebKit with the iPhone 13 profile and Chromium with the Pixel 7 profile, against the production build served by `wrangler dev` with the fake driver.
  - `US-085-AC4` — (ci) The class page's HTML, JS and CSS together are at most 150 KB gzipped, excluding fonts.

#### US-086 · Main window sizes

- **Description:** As a host on a small screen, I want the app to fit so that nothing is out of reach.
- **Acceptance criteria:**
  - `US-086-AC1` — (desktop) The main window opens at 1280×800 logical, minimum 1024×640, resizable (config test).
  - `US-086-AC2` — (desktop) At 1024×640, every control on Connect, Home, Settings, the builder and both live screens is reachable by vertical scrolling with no horizontal scrolling.
  - `US-086-AC3` — (desktop) No text starting "Preview:" appears on any screen.
  - `US-086-AC4` — (desktop) The window's size and position are restored on launch; a saved position on a monitor that no longer exists is replaced by a centred window on the primary monitor.

#### US-087 · Quit, relaunch and no autostart

- **Description:** As a host, I want predictable start and quit behaviour so that I do not leave sessions running by accident.
- **Acceptance criteria:**
  - `US-087-AC1` — (ci) No autostart plugin or login item is configured (config test).
  - `US-087-AC2` — (desktop) Quitting while this laptop shows an open session asks "A session is still open. Phones can keep sending until someone stops it. Quit anyway?" with Quit and Cancel; quitting leaves the session open on the relay.
  - `US-087-AC3` — (desktop) Relaunch opens Home when a key is stored and Connect otherwise.
  - `US-087-AC4` — (desktop) Launching the app a second time focuses the existing window instead of opening another.

#### US-088 · Relay refuses a dangerous configuration

- **Description:** As the owner, I want the relay to refuse to run misconfigured so that test mode never reaches production.
- **Acceptance criteria:**
  - `US-088-AC1` — (relay) `ENVIRONMENT=production` with `GOOGLE_DRIVER=fake` makes every request return 500 MISCONFIGURED "This server is not set up correctly." and logs the variable names, never values.
  - `US-088-AC2` — (relay) `GOOGLE_DRIVER=real` with a missing Google secret leaves host and public routes working, sets `google.state` to "needs_reconnect" and `lastError` to "Google settings missing: <names>".
  - `US-088-AC3` — (relay) A missing `PUBLIC_BASE_URL`, or one not starting `https://` (except `http://localhost` in development), returns MISCONFIGURED.
  - `US-088-AC4` — (relay) A missing `RATE_SALT` in production returns MISCONFIGURED.
  - `US-088-AC5` — (relay) Each check is tested by building the environment object and initialising the app, not by mocking the check.

#### US-089 · Old submissions are purged

- **Description:** As the owner, I want old answers removed from the relay so that it holds no more personal data than needed.
- **Acceptance criteria:**
  - `US-089-AC1` — (relay) The daily cron (19:00 UTC, 3 am SGT) deletes written submissions whose sitting stopped more than 30 days ago: one stopped 30 days and 1 minute ago is deleted, one stopped 29 days 23 hours ago is kept.
  - `US-089-AC2` — (relay) Pending submissions are never deleted, whatever their age.
  - `US-089-AC3` — (relay) Purging changes no count shown on Home.

#### US-090 · Google token kept alive

- **Description:** As the owner, I want the refresh token used regularly so that it does not expire from disuse.
- **Acceptance criteria:**
  - `US-090-AC1` — (relay) The weekly cron (expression `5 19 * * SUN`, Sunday 19:05 UTC) calls `refreshToken()` when the driver is real and the last Google success is older than 7 days, and records success.
  - `US-090-AC2` — (relay) A failure is handled as US-070.

#### US-091 · Relay schema and data foundation

- **Description:** As the owner, I want one reviewed schema so that every relay session builds on the same tables and constraints.
- **Acceptance criteria:**
  - `US-091-AC1` — (relay) Migration `0001_init.sql` creates every SC-15 table with: single-row `workspace` and `google_state` (CHECK id = 1); `items.code` UNIQUE; `items.kind` CHECK in ('class','event'); a partial unique index allowing one open sitting per item; `submissions.seq` INTEGER PRIMARY KEY AUTOINCREMENT, `submission_id` UNIQUE and UNIQUE (`sitting_id`, `row_number`); every column listed in the SC-15 table, including `fake_sheets`.
  - `US-091-AC2` — (relay) The test harness applies all migrations to a fresh local D1 before each test file.
  - `US-091-AC3` — (relay) Inserting a second open sitting for an item fails at the database.
  - `US-091-AC4` — (relay) Inserting a duplicate (`sitting_id`, `row_number`) fails at the database.

#### US-092 · Shared formatters and validators

- **Description:** As a developer session, I want one implementation of every format and rule so that phone, desktop and relay never disagree.
- **Acceptance criteria:**
  - `US-092-AC1` — (shared) For `2026-12-01T11:30:00Z`: date "1 Dec 2026", time "7:30 pm", weekday date "Tue 1 Dec 2026"; `2026-12-01T11:48:05Z` sheet time "7:48:05 pm"; `2026-11-30T16:00:00Z` time "12:00 am"; `2026-12-01T04:00:00Z` time "12:00 pm".
  - `US-092-AC2` — (shared) `tabTitle("1 Dec 2026", 1)` is "1 Dec 2026" and `tabTitle("1 Dec 2026", 2)` is "1 Dec 2026 (2)".
  - `US-092-AC3` — (shared) `normaliseKey("k7qm 4tx9-wr2d 8hnb")` is "K7QM4TX9WR2D8HNB"; O maps to 0, I and L to 1; a string with "U" is invalid; `formatKey` groups by four.
  - `US-092-AC4` — (shared) `cleanText` applies every SC-7 rule; tests cover `\r\n`, a control character, four newlines and an emoji count.
  - `US-092-AC5` — (shared) `itemMeta` returns the six B1 board strings for the six fixtures and the singular forms of SC-5.
  - `US-092-AC6` — (shared) One validation schema per SC-9 request body is exported and used by relay, phone and desktop.
  - `US-092-AC7` — (shared) Generated item codes and keys use only the SC-1 alphabet, have the right length and come from `crypto.getRandomValues`.
  - `US-092-AC8` — (shared) `countLabel` returns "questions this sitting" / "question this sitting" and "respondents so far" / "respondent so far" for counts other than 1 and for 1.

#### US-093 · CI pipeline

- **Description:** As the owner, I want CI that checks every PR cheaply so that problems show before merging.
- **Acceptance criteria:**
  - `US-093-AC1` — (ci) `.github/workflows/ci.yml` runs on pull requests and pushes to main, ignores Markdown-only changes, and cancels older runs on the same branch.
  - `US-093-AC2` — (ci) Its jobs (lint and typecheck, shared and desktop unit tests, relay tests, Playwright, Rust logic tests, coverage checksum report) all use `ubuntu-latest`.
  - `US-093-AC3` — (ci) A test parses the workflow files and asserts the triggers, path filters, concurrency and runner of every job.
  - `US-093-AC4` — (ci) `.github/workflows/release.yml` runs only on manual dispatch, creates the tag `v<version>` from `apps/desktop/package.json`, and declares macOS universal and Windows build jobs that upload `latest.json` and updater signatures to a draft release (workflow test).
  - `US-093-AC5` — [manual] The owner runs the Release workflow from the Actions tab with version 0.1.0, it finishes green, and the draft release holds the `.dmg`, the `-setup.exe`, the `.app.tar.gz`, their `.sig` files and `latest.json`. Owner, end of S10.
  - `US-093-AC6` — (ci) `.github/workflows/test-build.yml` runs only on manual dispatch, builds macOS universal (ad-hoc signed, with the `codesign -dv` check) and Windows apps with the display diagnostics screen enabled by a build flag, uses the repository variable `VITE_RELAY_URL` when it is set, and uploads them as workflow artifacts named `askfeedback-macos-test` and `askfeedback-windows-test`; a release build never enables that flag (workflow and config tests).

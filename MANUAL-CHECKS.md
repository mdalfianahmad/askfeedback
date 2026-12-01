# Manual checks

Every `[manual]` criterion in PRD.md. Only a person fills this in; sessions never do.

How to record a result: add a row to **Results** below. `python3 scripts/coverage_check.py PRD.md --release` fails while any criterion here lacks a PASS row with a date.

## Checklist

| ID | What to check | Who and when |
|---|---|---|
| US-004-AC5 | On the owner's Mac (macOS 12 or later) the entry appears in Keychain Access as `org.askfeedback.desktop` | Owner, after the cutover (CUTOVER.md step 12) |
| US-004-AC6 | On Windows 10/11 the entry appears in Credential Manager › Windows Credentials | Volunteer, before the first release is shared |
| US-026-AC4 | With an open class session on the owner's Mac, close the lid for 5 minutes while a phone sends 3 questions; after wake all 3 bubbles appear within 5 seconds | Owner, QA pass |
| US-032-AC4 | The screen matches B2 by eye at 1280×800 | Owner, QA pass |
| US-034-AC4 | An iPhone and an Android phone open the right page from 3 m off a 1080p projector and from the 560×800 window at arm's length | Owner, QA pass |
| US-035-AC6 | macOS (owner's Mac with an HDMI TV or projector), "Displays have separate Spaces" on and then off: the QR fills the external display and the main window stays usable on the laptop | Owner, end of S1 and QA pass |
| US-035-AC7 | macOS with the external display at a different scale from the laptop: the right display is filled with no offset | Owner, end of S1 |
| US-035-AC8 | Windows 10 and 11, extended mode, laptop at 125% or 150% and external at 100%: the external display is filled | Volunteer, before the first release is shared |
| US-036-AC3 | macOS mirrored mode: the fullscreen QR covers the shared picture and Esc returns | Owner, end of S1 |
| US-037-AC5 | Closing the QR window while fullscreen on macOS leaves the menu bar and Dock visible again | Owner, end of S1 |
| US-038-AC3 | Pulling the HDMI cable during fullscreen on macOS brings the QR window back onto the laptop screen within 4 seconds and the app stays usable | Owner, end of S1 |
| US-038-AC4 | The same on Windows | Volunteer, before the first release is shared |
| US-039-AC2 | On macOS, `pmset -g assertions` lists the app's display assertion during an open session and not after Stop | Owner, QA pass |
| US-064-AC8 | The class and event flows work on the oldest iPhone and the oldest Android phone the owner can borrow; the OS and browser versions are recorded | Owner, QA pass |
| US-080-AC4 | On a Mac that never had the app: download the `.dmg`, drag to Applications, the first open is blocked, System Settings › Privacy & Security › Open Anyway allows it, and the app opens Connect. Record the macOS version and the exact wording in INSTALL.md | Owner, first release |
| US-080-AC5 | The owner runs the Test build workflow once; its macOS job's `codesign -dv` step passes | Owner, end of S10 |
| US-081-AC2 | On Windows 10 and 11: SmartScreen shows a warning; "More info" then "Run anyway" starts the installer with no admin prompt; the app opens Connect. Record wording in INSTALL.md | Volunteer, before the first release is shared |
| US-082-AC7 | Updating 1.0.0 to 1.0.1 on the owner's Mac restarts on 1.0.1 still connected; if macOS asks for the login password to read the key, "Always Allow" works; record what appeared | Owner, second release |
| US-082-AC8 | The same on Windows | Volunteer, second release |
| US-083-AC2 | Uninstalling and reinstalling on the owner's Mac without Disconnect opens Home already connected | Owner, first release |
| US-084-AC4 | Per release: install the built app and run Connect, Home, class Start, QR fullscreen and Stop | Owner on Mac, volunteer on Windows; results in MANUAL-CHECKS.md |
| US-093-AC5 | The owner runs the Release workflow from the Actions tab with version 0.1.0, it finishes green, and the draft release holds the `.dmg`, the `-setup.exe`, the `.app.tar.gz`, their `.sig` files and `latest.json` | Owner, end of S10 |

## Results

Format: `| ID | who | device and OS version | PASS or FAIL | YYYY-MM-DD |` (add notes under the table).

| ID | Who | Device and OS | Result | Date |
|---|---|---|---|---|

# Installing Ask & Feedback

The desktop app is free and is not signed with an Apple or Microsoft certificate, so macOS and Windows warn before the first open. This page says what to expect and what to press.

Downloads: the latest release at https://github.com/mdalfianahmad/askfeedback/releases (the `.dmg` for macOS, the `-setup.exe` for Windows).

Nothing on this page has been checked on a real computer yet. Every step that describes an operating-system screen is marked (unverified) until someone follows it and records the OS version, the date and the exact wording. When you check a procedure, change its **Status:** line to `verified on <OS version>, <YYYY-MM-DD>.` and fix any wording that differed.

## macOS

Needs macOS 12 (Monterey) or later, on an Apple Silicon or Intel Mac (one universal app).

### Install

**Status:** unverified.

1. Download the file ending in `_universal.dmg` from the latest release.
2. Open the `.dmg` and drag **Ask & Feedback** onto the Applications folder. Eject the disk image.
3. Open Ask & Feedback from Applications. macOS blocks the first open because the app is not from an identified developer; the Gatekeeper message names the app and offers Done or Move to Trash. Press Done. (unverified)
4. Open System Settings › Privacy & Security, scroll to Security, and press Open Anyway next to the message about Ask & Feedback. (unverified)
5. Confirm with Open Anyway (or Open) in the dialog that follows, and enter your Mac login password if asked. (unverified)
6. The app opens on **Connect this computer**. Paste the workspace key.

Record the macOS version and the exact wording of each message here when you check it (US-080-AC4).

### Update

**Status:** unverified.

1. The app checks for a new version when it starts and every 6 hours. When one is ready, Home shows a banner: Version X.Y.Z is ready. Restart to update.
2. Press **Restart now**. The app downloads the update, checks its signature, installs it and opens again on the new version, still connected. Press **Later** to keep working; nothing is installed until you press Restart now.
3. Restart now is disabled while a live screen or a QR window is open. Finish or leave the live screen first.
4. Settings › App shows the version and has **Check for updates**.
5. After an update, macOS may ask for your login password so the new version can read the saved key; choose Always Allow. (unverified)
6. Whether an update downloaded by the app is checked by Gatekeeper again is not known yet. (unverified)

If the banner says the update couldn't be installed, keep using the current version and download the new `.dmg` from the release page later.

### Uninstall

**Status:** unverified.

1. To remove the saved workspace key too, first open Settings and press **Disconnect this computer**. Otherwise the key stays in your login Keychain after the app is gone, and a reinstall opens Home already connected.
2. Quit Ask & Feedback.
3. In Finder › Applications, drag Ask & Feedback to the Trash (or right-click › Move to Trash).
4. Optional, to delete the key by hand after uninstalling without Disconnect: open Keychain Access (Applications › Utilities), select the login keychain, search for `org.askfeedback.desktop`, select the item whose account is `workspace-key`, and choose Delete from the Edit menu. An item with the account `workspace-key-pending` may also exist after an interrupted key rotation; delete it the same way. The search field and menu names are from Keychain Access and may differ on newer macOS. (unverified)
5. Optional: remove the window-position file in `~/Library/Application Support/org.askfeedback.desktop`.

## Windows

Needs Windows 10 or 11 (64-bit). No administrator rights: the installer puts the app in your user account only. If Microsoft Edge WebView2 is missing, the installer downloads it.

### Install

**Status:** unverified.

1. Download the file ending in `_x64-setup.exe` from the latest release.
2. Open it. Microsoft Defender SmartScreen shows a warning that it prevented an unrecognised app from starting. (unverified)
3. Press More info, check the app name, then press Run anyway. (unverified)
4. The installer should not ask for administrator rights (no User Account Control prompt). If one appears, record it here. (unverified)
5. Follow the installer; it starts Ask & Feedback at the end. The app opens on **Connect this computer**. Paste the workspace key.

Record the Windows version and the exact wording of each message here when you check it (US-081-AC2).

### Update

**Status:** unverified.

1. As on macOS: the app checks at start and every 6 hours, Home shows the banner, and nothing installs until you press **Restart now** (disabled while a live screen or a QR window is open).
2. On Restart now, a small installer progress window appears and the app opens again on the new version, still connected. (unverified)
3. Whether SmartScreen checks an update downloaded by the app is not known yet. (unverified)

### Uninstall

**Status:** unverified.

1. To remove the saved workspace key too, first open Settings and press **Disconnect this computer**. Otherwise the key stays in Windows Credential Manager after the app is gone, and a reinstall opens Home already connected.
2. Quit Ask & Feedback.
3. Open Settings › Apps › Installed apps (Windows 11) or Apps & features (Windows 10), find Ask & Feedback, and choose Uninstall. (unverified)
4. Optional, to delete the key by hand after uninstalling without Disconnect: open Control Panel › Credential Manager › Windows Credentials, find the generic credential whose name contains `org.askfeedback.desktop` (expected `workspace-key.org.askfeedback.desktop`), expand it and press Remove. A second one containing `workspace-key-pending` may exist after an interrupted key rotation; remove it the same way. (unverified)

## Releasing (owner)

1. Bump `version` in `apps/desktop/package.json` and `apps/desktop/src-tauri/Cargo.toml` to the same `MAJOR.MINOR.PATCH` in a PR (a config test checks they match). `tauri.conf.json` reads the version from `package.json`.
2. Make sure the repository has the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and the variable `VITE_RELAY_URL` (the relay's public https URL). The workflow refuses to build without an https `VITE_RELAY_URL`.
3. Actions › Release › Run workflow, with the same version. It builds macOS, then Windows, and uploads to a draft release `v<version>`.
4. Check the draft holds the `.dmg`, the `-setup.exe`, the `.app.tar.gz`, their `.sig` files and `latest.json` (with macOS and Windows entries), then publish it. GitHub creates the tag when the draft is published, and only published releases reach the in-app updater.

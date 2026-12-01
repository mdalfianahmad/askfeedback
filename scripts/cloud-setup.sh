#!/bin/bash
# Ask & Feedback: setup script for the Claude Code cloud environment "askfeedback".
# Runs as root on Ubuntu 24.04 before each new session; the result is cached for about 7 days.
# Needs network access "Limited" with "Allow package managers" ticked, plus these allowed domains:
#   cdn.playwright.dev
#   playwright.download.prss.microsoft.com
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# Tauri 2 Linux build libraries (so the desktop crate compiles and its Rust tests run here).
apt-get update -y
apt-get install -y --no-install-recommends \
  build-essential pkg-config file curl wget \
  libwebkit2gtk-4.1-dev libgtk-3-dev libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev

# Keep Rust current if rustup is present (Tauri needs a recent stable toolchain).
if command -v rustup >/dev/null 2>&1; then rustup update stable || true; fi

# Playwright: system libraries for WebKit and Chromium, plus the browsers.
# Sessions re-run `npx playwright install webkit chromium` if the project pins a newer Playwright.
npx -y playwright@1 install --with-deps webkit chromium

echo "askfeedback cloud setup done"

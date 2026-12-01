#!/bin/bash
# Ask & Feedback: build, apply database migrations to Cloudflare, and deploy the relay.
# Owner-only. Run from anywhere inside the repository on a computer signed in with `npx wrangler login`.
# Build sessions never run this (deploys and --remote are blocked in .claude/settings.json).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
npm ci
npm run build
cd apps/relay
npx wrangler d1 migrations apply askfeedback --remote
npx wrangler deploy

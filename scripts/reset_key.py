#!/usr/bin/env python3
"""
reset_key.py — owner-only recovery when the workspace key is lost (SETUP.md part H).

Prints a new workspace key and the one SQL statement that installs its hash in the
relay database. The key is generated here, on your computer; only its SHA-256 hash
goes to the database. Run the printed wrangler command yourself.

Usage:
    python3 scripts/reset_key.py              prints the key
    python3 scripts/reset_key.py --clipboard  copies the key to the macOS clipboard and prints it masked
"""

import hashlib
import secrets
import subprocess
import sys

ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"  # SC-1 / SC-2 (Crockford base-32)


def new_key() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(16))


def formatted(key: str) -> str:
    return "-".join(key[i:i + 4] for i in range(0, 16, 4))


def main():
    key = new_key()
    digest = hashlib.sha256(key.encode("ascii")).hexdigest()
    sql = f"UPDATE workspace SET key_hash = '{digest}', rotated_at = CAST(strftime('%s','now') AS INTEGER) * 1000 WHERE id = 1;"
    if "--clipboard" in sys.argv:
        subprocess.run(["pbcopy"], input=formatted(key).encode("ascii"), check=True)
        print("New workspace key copied to the clipboard (paste it into your password manager now):")
        print("  ****-****-****-" + key[12:])
    else:
        print("New workspace key (save it in your password manager now):")
        print(f"  {formatted(key)}")
    print()
    print("From the apps/relay folder, run this one command:")
    print(f'  npx wrangler d1 execute askfeedback --remote --command "{sql}"')
    print()
    print("Then, on each laptop: Settings › Disconnect this computer, and connect with the new key.")


if __name__ == "__main__":
    main()

# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""DevOps Shack branding + integrity check. DO NOT EDIT.

© 2026 DevOps Shack (devopsshack.com) · see LICENSE in the repository root.
verify_brand() runs when the application starts: if the branding below is changed,
the application refuses to start. Every HTTP response carries the DevOps Shack headers.
"""
import sys

BRAND = {
    "name": "DevOps Shack",
    "url": "https://devopsshack.com",
    "notice": "© 2026 DevOps Shack (devopsshack.com). Created by Aditya Jaiswal for DevOps Shack training. Removing or altering this branding is not permitted.",
    "fingerprint": "161fd73c",
    "project": "Project 11 · ShackCloud Platform · notification-service",
}
HEADERS = {
    "X-Built-By": "DevOps Shack (devopsshack.com)",
    "X-DevOps-Shack-Project": BRAND["project"].replace("·", "-"),   # headers must be ASCII
    "X-DevOps-Shack-Fingerprint": BRAND["fingerprint"],
}


def fnv1a(text: str) -> str:
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def brand_intact() -> bool:
    return fnv1a(f"{BRAND['name']}|{BRAND['url']}|{BRAND['notice']}") == BRAND["fingerprint"]


def verify_brand() -> None:
    """Stops the process if the branding was altered."""
    if not brand_intact():
        print("DevOps Shack branding was altered (fingerprint mismatch). Restore brand.py - see LICENSE.", file=sys.stderr)
        sys.exit(78)
    print(f"\n  ∞ DevOps Shack · Build Tools Module · {BRAND['project']}\n  {BRAND['notice']}\n")

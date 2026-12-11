#!/usr/bin/env python3
"""Deterministic privacy, secret, and brand-boundary guard for Vibe Feedback.

Runs in CI and locally to guarantee:
1. Zero leaked API keys, tokens, private keys, or personal machine paths.
2. Zero private paid-community style recipes, private lessons, or workspace internals.
3. Zero mentions of competing third-party video editors.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SKIP_DIRS = {
    ".git",
    "node_modules",
    "dist",
    "build",
    "__pycache__",
    ".venv",
    "venv",
    "assets",
}

TEXT_EXTENSIONS = {
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".py",
    ".json",
    ".md",
    ".yml",
    ".yaml",
    ".toml",
    ".html",
    ".css",
    ".sh",
}

SELF_ALLOW = {"scripts/privacy_guard.py", "scripts/verify_feedback_artifact.py"}

FORBIDDEN_PATTERNS: list[tuple[str, re.Pattern[str], set[str]]] = [
    (
        "Hardcoded local user home directory path",
        re.compile(
            r"(?:/Users/[a-zA-Z0-9._-]+/(?:Desktop|Documents|Developer|Applications)/|C:\\\\Users\\\\[a-zA-Z0-9._-]+\\\\)",
            re.IGNORECASE,
        ),
        SELF_ALLOW,
    ),
    (
        "Secret or API token pattern",
        re.compile(
            r"(?:sk-ant-[a-zA-Z0-9_-]{12,}|sk-proj-[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|AIzaSy[a-zA-Z0-9_-]{20,})"
        ),
        SELF_ALLOW,
    ),
    (
        "Private key header",
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
        SELF_ALLOW,
    ),
    (
        "Private workspace or paid-community leak",
        re.compile(
            r"(?:Super Intelligence|Vibe Editors Paid Community|vibe-editors-pack|Payton Sketch|gentlemen-style|KuRYXejniLRDZcbHBbAbLb|8ePirYMJ2bqNviFUFX3SiX|qgGsAgf8h5S7XTZZSCcs49)",
            re.IGNORECASE,
        ),
        SELF_ALLOW,
    ),
    (
        "Competitor video editor reference",
        re.compile(
            r"(?:\bscarlet\b|\.tsrct|tesseract-motion|tesseract-video|tesseract-3d|\btesseract\b|mirage\.app|frame\.io)",
            re.IGNORECASE,
        ),
        SELF_ALLOW,
    ),
]


def scan_repo() -> list[str]:
    violations: list[str] = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fname in filenames:
            path = Path(dirpath) / fname
            if fname == "package-lock.json":
                continue
            if path.suffix.lower() not in TEXT_EXTENSIONS:
                continue
            rel = path.relative_to(ROOT).as_posix()
            try:
                content = path.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            for label, pattern, allowlist in FORBIDDEN_PATTERNS:
                if rel in allowlist:
                    continue
                for idx, line in enumerate(content.splitlines(), start=1):
                    if pattern.search(line):
                        violations.append(f"{rel}:{idx}: [{label}] {line.strip()[:120]}")
    return violations


def main() -> int:
    violations = scan_repo()
    if violations:
        print("PRIVACY / BOUNDARY GUARD FAILED:", file=sys.stderr)
        for v in violations:
            print(f"  - {v}", file=sys.stderr)
        return 1
    print("Privacy, secret, and brand-boundary guard passed (0 violations).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

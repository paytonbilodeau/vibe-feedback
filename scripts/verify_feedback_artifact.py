#!/usr/bin/env python3
"""Regression guard for Vibe Feedback (app/VibeFeedback.jsx, app/index.html, skill, and docs).

Checks:
- Claude downloads + dictation capabilities and declined/rate_limited save guard
- Zero-dark-flash lazy theme initialization and root background tracking
- Light-mode white swatch border and mark count contrast tokens
- Core v1.2 features (3-mode compare, safe guides, I/O range, quick chips, hover pins, JSON I/O, shortcuts)
- Sample waveform without fetch on a data: URL, JPEG frames, vibe-note exports, checklist and Want more? prompt
- Skill sections (checklist, vibe-note reading, page build), README "Page or repo?" and install-skill script
- Strictly 2-way AI Editor | Human Editor toggle
- Zero external CDN tags, adaptive dark/light SVG favicon, clean Vibe Feedback branding
- Zero competitor brand names and zero em dashes across app, skill, README, and docs
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JSX = ROOT / "app" / "VibeFeedback.jsx"
HTML = ROOT / "app" / "index.html"
SKILL = ROOT / "skills" / "vibe-feedback" / "SKILL.md"
DOCS = [
    SKILL,
    ROOT / "skills" / "vibe-feedback" / "references" / "review-principles.md",
    ROOT / "skills" / "vibe-feedback" / "references" / "learning-pass.md",
    ROOT / "docs" / "CLAUDE-ARTIFACT-GUIDE.md",
    ROOT / "docs" / "vibe-note-format.md",
    ROOT / "README.md",
    ROOT / "CONTRIBUTING.md",
]

COMPETITOR_RE = re.compile(
    r"(?:\bscarlet\b|\btesseract\b|\.tsrct|frame\.io|mirage\.app)", re.IGNORECASE
)


def main() -> int:
    errors: list[str] = []
    jsx = JSX.read_text(encoding="utf-8")
    html = HTML.read_text(encoding="utf-8")

    editor_modes_block = re.search(r"const EDITOR_MODES\s*=\s*\[(.*?)\];", jsx, re.S)
    editor_mode_ids = (
        re.findall(r'id:\s*"([^"]+)"', editor_modes_block.group(1))
        if editor_modes_block
        else []
    )

    jsx_checks = [
        (
            'host.use("downloads")' in jsx or 'claude.use("downloads")' in jsx,
            "Missing Claude downloads capability hook",
        ),
        (
            'window.claude.use("dictation")' in jsx,
            "Missing Claude dictation capability hook for Hold V",
        ),
        (
            jsx.count('outcome === "declined"') >= 2
            and jsx.count('outcome === "rate_limited"') >= 2,
            "Cancelled save dialog guard (declined / rate_limited) must exist in both PNG and JSON save paths",
        ),
        (
            "useState(() =>" in jsx and "vibe-feedback-theme" in jsx,
            "Theme must initialize lazily in useState(() => ...) using vibe-feedback-theme",
        ),
        (
            "document.documentElement.style.backgroundColor" in jsx,
            "Root document backgroundColor must track light/dark theme",
        ),
        (
            "swatchIdle" in jsx and "border-[#B8B2AD]" in jsx,
            "Missing light-mode visible border token (swatchIdle) for white markup swatch",
        ),
        (
            "markCount" in jsx and "text-[#3F7F5E]" in jsx,
            "Missing light-mode contrast token (markCount) for mark count label",
        ),
        (
            all(
                tok in jsx
                for tok in [
                    "compareView",
                    "flipToV2",
                    "wipePct",
                    "safeGuide",
                    "markRangeIn",
                    "markRangeOut",
                    "hoveredPinId",
                    "QUICK_CHIPS",
                    "toggleResolved",
                    "handleImportJson",
                    "downloadJsonExport",
                    "downloadEdlExport",
                    "downloadCsvExport",
                    "downloadContactSheetExport",
                    "decodeAudioWaveformPeaks",
                    "SAFE_DATA_IMAGE_RE",
                    "sanitizeImportedNote",
                    "shortcutsOpen",
                    "loopRange",
                    "timelineFps",
                    "vibe-feedback-session",
                    "toggleMute",
                    "editingNoteId",
                    "onPageDrop",
                ]
            ),
            "Missing required Vibe Feedback interactive or security features",
        ),
        (
            editor_mode_ids == ["ai", "human"],
            f"EDITOR_MODES must be strictly ['ai', 'human'], got {editor_mode_ids}",
        ),
        (
            "export default function VibeFeedback()" in jsx
            and "Vibe Edit Feedback" not in jsx
            and "github.com/paytonbilodeau/vibe-feedback" in jsx
            and "L203.27 135.00 Q212.77 110.00 239.00 110.00" in jsx,
            "VibeFeedback.jsx VF branding or repo rename is incomplete",
        ),
        (
            COMPETITOR_RE.search(jsx) is None,
            "Competitor brand name found in app/VibeFeedback.jsx",
        ),
        (
            "\u2014" not in jsx,
            "Em dash found in app/VibeFeedback.jsx",
        ),
        (
            "fetch(fieldNotes" not in jsx and "dataUrlToBytes(fieldNotes)" in jsx,
            "Sample waveform must decode the embedded bytes; hosts can block fetch on data: URLs",
        ),
        (
            'toDataURL("image/png")' not in jsx and '"image/jpeg"' in jsx,
            "Marked frames and the contact sheet must save as JPEG to keep recovery and exports small",
        ),
        (
            all(label in jsx for label in ["Notes for AI (.json)", "All frames (.zip)", "Contact sheet (.jpg)"]),
            "Export menu must offer Notes for AI (.json), All frames (.zip) and Contact sheet (.jpg)",
        ),
        (
            "fromVibeNote" in jsx and "toVibeNote" in jsx and "REVIEW_CHECKLIST" in jsx and "WANT_MORE_PROMPT" in jsx,
            "Missing vibe-note import/export, review checklist or Want more? prompt",
        ),
    ]
    for ok, msg in jsx_checks:
        if not ok:
            errors.append(f"JSX: {msg}")

    ext_tags = re.findall(r"<(?:script|link)[^>]*(?:src|href)=['\"]https?://", html, re.I)
    html_checks = [
        (len(ext_tags) == 0, f"External CDN tags found in app/index.html: {ext_tags}"),
        (
            "<title>Vibe Feedback</title>" in html,
            "Missing <title>Vibe Feedback</title> in app/index.html",
        ),
        (
            'rel="icon"' in html
            and "data:image/svg+xml" in html
            and "prefers-color-scheme:dark" in html
            and "L203.27%20135.00" not in html
            and "L203.27 135.00" in html,
            "Missing adaptive dark/light inline VF SVG favicon in app/index.html",
        ),
        (
            "vibe-feedback-theme" in html
            and 'document.documentElement.style.backgroundColor="#F2F0EF"' in html,
            "Missing zero-dark-flash head theme script in app/index.html",
        ),
        (
            "dictation" in html and "downloads" in html and "declined" in html,
            "app/index.html bundle looks stale (missing dictation/downloads/declined handlers)",
        ),
        (
            "#b8b2ad" in html.lower() and "#3f7f5e" in html.lower(),
            "app/index.html bundle looks stale (missing light-mode contrast tokens)",
        ),
        (
            "github.com/paytonbilodeau/vibe-feedback" in html
            and "Vibe Edit Feedback" not in html,
            "app/index.html branding looks stale",
        ),
        (
            COMPETITOR_RE.search(html) is None,
            "Competitor brand name found in app/index.html",
        ),
        (
            "\u2014" not in html,
            "Em dash found in app/index.html",
        ),
    ]
    for ok, msg in html_checks:
        if not ok:
            errors.append(f"HTML: {msg}")

    for doc_path in DOCS:
        if not doc_path.exists():
            continue
        rel = doc_path.relative_to(ROOT).as_posix()
        text = doc_path.read_text(encoding="utf-8")
        if COMPETITOR_RE.search(text):
            errors.append(f"{rel}: Competitor brand name found")
        if "\u2014" in text:
            errors.append(f"{rel}: Em dash found")

    if not SKILL.exists():
        errors.append("Missing portable cross-AI skill at skills/vibe-feedback/SKILL.md")
    else:
        skill_text = SKILL.read_text(encoding="utf-8")
        for req in [
            "Claude",
            "Codex",
            "ChatGPT",
            "Antigravity",
            "Cursor",
            "OpenCode",
            "Grok Build",
            "Bike Method",
            "AI Editor",
            "Human Editor",
            "9:16",
            "16:9",
        ]:
            if req not in skill_text:
                errors.append(f"skills/vibe-feedback/SKILL.md: missing expected guidance '{req}'")
        for req in ["What to check in a cut", "vibe-note", "Make this a page in Claude", "checkout.txt"]:
            if req not in skill_text:
                errors.append(f"skills/vibe-feedback/SKILL.md: missing section or term '{req}'")

    readme_text = (ROOT / "README.md").read_text(encoding="utf-8")
    for req in ["## Page or repo?", "npm run install-skill", "Notes for AI (.json)"]:
        if req not in readme_text:
            errors.append(f"README.md: missing '{req}'")
    if not (ROOT / "scripts" / "install_skill.mjs").exists():
        errors.append("Missing scripts/install_skill.mjs")

    brand_dir = ROOT / "assets" / "brand"
    for req_brand in [
        "brand-colors.json",
        "vibe-feedback-icon-on-dark.svg",
        "vibe-feedback-icon-on-light.svg",
        "vibe-feedback-logo-on-dark.svg",
        "vibe-feedback-logo-on-light.svg",
        "vibe-feedback-icon-on-dark-4k.png",
        "vibe-feedback-logo-on-dark-4k.png",
        "vibe-feedback-macos-app-icon-1024.png",
    ]:
        if not (brand_dir / req_brand).exists():
            errors.append(f"assets/brand/{req_brand}: Missing canonical brand asset")

    if errors:
        print("Vibe Feedback verification FAILED:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(
        f"Vibe Feedback verification passed (JSX {len(jsx):,} chars, HTML {len(html):,} bytes)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

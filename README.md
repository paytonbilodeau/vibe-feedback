<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/vibe-feedback-logo-on-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/vibe-feedback-logo-on-light.svg" />
    <img alt="Vibe Feedback" src="assets/brand/vibe-feedback-logo-on-dark.svg" width="440" />
  </picture>
</p>

<p align="center">
  <strong>Give timestamped, circled video feedback in seconds so your AI video editor (and editing skills) get noticeably better after every video.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-0F583D.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-feedback/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/paytonbilodeau/vibe-feedback/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a"><img alt="Open Live in Claude" src="https://img.shields.io/badge/Claude%20Artifact-Open%20Vibe%20Feedback-3F7F5E.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-edit"><img alt="Companion: Vibe Edit" src="https://img.shields.io/badge/Companion-Vibe%20Edit-1D4E3A.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-package"><img alt="Companion: Vibe Package" src="https://img.shields.io/badge/Companion-Vibe%20Package-1D4E3A.svg" /></a>
  <a href="https://vibeeditors.com"><img alt="Community: Vibe Editors" src="https://img.shields.io/badge/Community-Vibe%20Editors-252525.svg" /></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/vibe-feedback-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/vibe-feedback-light.png" />
    <img alt="Vibe Feedback app showing circled frame markup, queued timestamped notes, and 1-click AI Revision Prompt" src="assets/vibe-feedback-dark.png" width="100%" />
  </picture>
</p>

<details>
<summary>See both Dark Mode and Light Mode screenshots</summary>
<br />
<table>
  <tr>
    <td><img alt="Vibe Feedback Dark Mode" src="assets/vibe-feedback-dark.png" /></td>
    <td><img alt="Vibe Feedback Light Mode" src="assets/vibe-feedback-light.png" /></td>
  </tr>
</table>
</details>

## Paste This One Line Into Any AI to Get Started

Works in **Claude, Claude Code, Codex, ChatGPT, Antigravity, Gemini, Cursor, OpenCode, and Grok Build**:

```text
Clone https://github.com/paytonbilodeau/vibe-feedback, install the skills/vibe-feedback skill into my AI skills folder, and open app/index.html in my browser so I can review my next video edit.
```

---

## Why I Built Vibe Feedback

When I first started getting AI to edit my videos, the hardest part was honestly giving clean feedback. I would watch a cut back at 1.5x or 2x, pause, type out a clunky timestamp, try to describe in text which graphic drifted too far down into the TikTok buttons, and then watch my AI make the exact same mistake on the next video anyway.

I built **Vibe Feedback** to solve that whole loop in one simple, free tool (plus a portable skill your AI can actually read).

You drop a video into your browser, watch it fast, pause where something feels off, circle the exact spot right on the frame, hold `V` to dictate what should change (way faster than typing), and copy one clean revision brief straight back into your AI video editor. Better yet, you mark the recurring mistakes as permanent **Bike Method** rules so your editing skills improve after every single video instead of starting from scratch every time.

And if you are working with a human video editor on a project, flip the 2-way **AI Editor | Human Editor** switch at the bottom right and it strips out all the AI prompt stuff and gives you clean, polite timestamped notes ready for Slack, WhatsApp, or email.

---

## Three Ways to Use It (All Free, Zero Uploads)

Your video files never leave your computer. Everything runs 100% locally inside your browser.

### 1. Open the Live Claude Artifact (Zero Install)
- **Live public link:** **[https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a](https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a)** (listed on [Payton's public Claude profile](https://claude.ai/u/paytonbilodeau))
- **Source & publish guide:** [`app/VibeFeedback.jsx`](app/VibeFeedback.jsx) + [`docs/CLAUDE-ARTIFACT-GUIDE.md`](docs/CLAUDE-ARTIFACT-GUIDE.md)
- Runs directly inside Claude Web and Claude Desktop with `Hold V` voice dictation and direct saving of circled frame PNGs and JSON files via Claude's `dictation` and `downloads` capabilities.
- Inside Claude Desktop, click **Install as App** on the Artifact header to pin Vibe Feedback right next to your terminal.

### 2. Double-Click Offline in Any Browser
- Download or clone this repo and double-click **[`app/index.html`](app/index.html)**.
- It is one single self-contained HTML file with zero external CDN requests, zero servers to boot, and zero logins. Works on an airplane if you want.

### 3. Install the Portable Cross-AI Skill
Copy **[`skills/vibe-feedback/`](skills/vibe-feedback/SKILL.md)** into your AI agent's skills directory (`.claude/skills/`, `.agents/skills/`, `.codex/skills/`, Cursor rules, or upload the markdown files to ChatGPT / Gemini Projects).

Here is what the skill teaches your AI right out of the box:
1. **Spin up an interactive visual reviewer on any AI:** instructs Claude, ChatGPT, Gemini, Antigravity, Codex, Cursor, OpenCode, or Grok Build to launch Vibe Feedback (or a native interactive canvas reviewer) whenever you review a video cut or curate motion graphics options.
2. **Real long-form and short-form review checklists ([`references/review-principles.md`](skills/vibe-feedback/references/review-principles.md)):** staged cuts-first review order, audio-only hook and clarity checks, waveform-edge join tightening (because transcripts miss clipped word endings and hidden stutters), demo readability on phones, `9:16` and `16:9` safe-zone discipline, motion variety rules, single-pass audio sync, and truthful packaging checks.
3. **Clean, verified revision execution:** tracks every note in an unambiguous table tied to the reviewed version and spoken quote, makes the smallest direct fix first, and checks contiguous frames around changed seams before handing back.
4. **Post-Edit Learning Pass ([`references/learning-pass.md`](skills/vibe-feedback/references/learning-pass.md)):** separates one-off clip fixes from permanent Bike Method rules, edits or deletes conflicting old lines before appending new rules (so your skill files never bloat into nonsense), maintains a 15-line Pre-Edit Checklist, and logs creative verdicts in a Taste Library.

---

## What Is Inside the App

- **Fast review playback & local audio waveform:** scrub at `1x`, `1.5x`, `2x`, or `3x` over a browser-decoded audio waveform (spot dead air and breath spikes visually), step frame by frame with `[` and `]` at `24`, `25`, `30`, or `60` fps, mute-test with `U`, loop a marked In/Out range with `K`, jump 5 seconds with `J` and `L`, triage queued notes with `<` / `>` and `R`, and mark In/Out time ranges with `I` and `O`.
- **Drop, revise, and restore:** drop a video on the page to open it, then drop the next cut to compare it as v2 without wiping notes. Edit queued note text in place. `Cmd/Ctrl+Z` undoes the last screen mark or restores the last deleted note. A previous review stays in this browser and loads only when you click Restore.
- **Circle directly on the video frame + 1-paste Contact Sheet:** draw circles (`C`), freehand (`P`), boxes (`B`), arrows (`A`), or pins (`M`) right over the paused frame. Drawings hide cleanly as soon as you hit play, and every marked note saves normalized `[0..1]` coordinates, an individual PNG, and a 1-click multi-frame **Contact Sheet (.png)** to paste every circled beat into any AI at once.
- **Voice dictation (`Hold V`):** dictate feedback notes naturally instead of typing. Uses Claude's native dictation inside Claude and browser SpeechRecognition everywhere else.
- **3-mode Before / After comparison (`v1` vs `v2`):** load a second cut and compare with a draggable Wipe Curtain slider, Side-by-Side view, or instant zero-reset `\` keyboard flip at the exact same frame.
- **Aspect-fitted safe-zone guides:** cycle `9:16` (Instagram Reels / TikTok / YouTube Shorts UI zones) and `16:9` (`90%` title safe) fitted cleanly to the actual video frame.
- **Optional SRT / WebVTT transcript matching:** paste an `.srt`, `.vtt`, or timestamped transcript and every note automatically quotes the exact spoken line at that timestamp (huge help when earlier cuts shift timestamps later).
- **Quick critique chips, Open/Resolved tracking, and multi-format Export:** 1-click chips for common fixes, hover tooltips on timeline pins, `?` shortcuts modal, session JSON import/export, plus **DaVinci Resolve Markers (`.edl`)** (`Timelines -> Import -> Timeline Markers from EDL`) and **CSV (`.csv`)** marker exports for human NLE timelines.
- **2-way AI Editor | Human Editor toggle:** switch between structured AI Revision Prompts (plus the Bike Method **Learning Pass** tab) and clean Human Editor notes in one click.
- **Dark Mode and Light Mode:** adaptive dark/light SVG favicon and zero-flash saved theme preference.

---

## Wait, What Are You Selling Me?

Nothing inside this repo. **Vibe Feedback** is 100% free and MIT-licensed. There is no account wall, no per-seat fee, no watermark, and no server touching your footage.

If you want the full free, open-source local AI video editor that pairs directly with this feedback loop (cutting, local 4-mic audio mastering, color grading, motion graphics templates, and style locking), grab **[github.com/paytonbilodeau/vibe-edit](https://github.com/paytonbilodeau/vibe-edit)**. For free YouTube thumbnail and title testing before you publish, grab **[github.com/paytonbilodeau/vibe-package](https://github.com/paytonbilodeau/vibe-package)** ([open live Claude Artifact](https://claude.ai/artifact/98WuK2yd9jo1yGYh1XohER)).

I share tools like this for free because it helps people actually get good at AI video editing and see what is possible on the AI subscription they already pay for. If you ever want my private custom motion styles, full step-by-step training, and community, that lives separately over at [vibeeditors.com](https://vibeeditors.com), completely optional.

---

## Project Layout and 1-Command Rebuild

```text
vibe-feedback/
├── app/
│   ├── VibeFeedback.jsx                 # React source for Claude Artifacts & local builds
│   └── index.html                       # Single self-contained zero-CDN offline app
├── skills/
│   └── vibe-feedback/
│       ├── SKILL.md                     # Portable cross-AI video feedback skill
│       └── references/
│           ├── review-principles.md     # Long-form & short-form review checklists
│           └── learning-pass.md         # Bike Method, Taste Library & retrospective prompt
├── docs/
│   └── CLAUDE-ARTIFACT-GUIDE.md         # Claude Artifact, Explore & Desktop App guide
├── scripts/
│   ├── build_bundle.mjs                 # Rebuilds app/index.html from app/VibeFeedback.jsx
│   ├── privacy_guard.py                 # Blocks secrets, private paths & competitor leaks
│   └── verify_feedback_artifact.py      # Regression checks on JSX, HTML, skill & docs
└── assets/
    ├── brand/                           # Outlined VF dark/light SVGs, 4K PNGs, macOS icon & palette
    ├── vibe-feedback-dark.png           # High-DPI dark mode screenshot
    └── vibe-feedback-light.png          # High-DPI light mode screenshot
```

If you edit `app/VibeFeedback.jsx`, rebuild the offline zero-CDN HTML bundle and run all checks in two lines:

```bash
npm install
npm run test
```

See [`docs/CLAUDE-ARTIFACT-GUIDE.md`](docs/CLAUDE-ARTIFACT-GUIDE.md) for step-by-step instructions to publish updates to Claude Explore or install Vibe Feedback as a standalone Claude Desktop app.

---

P.S. Pair Vibe Feedback with **[Vibe Edit](https://github.com/paytonbilodeau/vibe-edit)** (free local AI video editor) and **[Vibe Package](https://github.com/paytonbilodeau/vibe-package)** (free YouTube thumbnail and packaging studio), or grab my free 22-day AI video editing guide at [vibeeditors.com](https://vibeeditors.com).

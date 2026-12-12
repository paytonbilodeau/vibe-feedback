<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/vibe-feedback-logo-on-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/vibe-feedback-logo-on-light.svg" />
    <img alt="Vibe Feedback" src="assets/brand/vibe-feedback-logo-on-dark.svg" width="440" />
  </picture>
</p>

<p align="center">
  <strong>Pause on a frame, circle the problem and give your editor a list of timed fixes.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-0F583D.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-feedback/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/paytonbilodeau/vibe-feedback/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a"><img alt="Open Live in Claude" src="https://img.shields.io/badge/Claude%20Artifact-Open%20Vibe%20Feedback-3F7F5E.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-edit"><img alt="Companion: Vibe Edit" src="https://img.shields.io/badge/Companion-Vibe%20Edit-1D4E3A.svg" /></a>
  <a href="https://github.com/paytonbilodeau/vibe-package"><img alt="Companion: Vibe Package" src="https://img.shields.io/badge/Companion-Vibe%20Package-1D4E3A.svg" /></a>
  <a href="https://vibeeditors.com"><img alt="Community: Vibe Editors" src="https://img.shields.io/badge/Community-Vibe%20Editors-252525.svg" /></a>
</p>

## Set this up for my AI

```text
Set up https://github.com/paytonbilodeau/vibe-feedback. Reuse a clean checkout or clone it, preserve local customizations and install skills/vibe-feedback if the host supports skills. Open app/index.html locally. Try the sample, jump to the title note and check the Human Editor preview. Exit the sample and tell me what worked. Keep my footage on this device.
```

**[Open in Claude](https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a)** or download [the single HTML file](app/index.html) using GitHub’s download button and open it in your browser. The sample includes a short original film, two annotated frames and a real audio waveform.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/vibe-feedback-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/vibe-feedback-light.png" />
    <img alt="Vibe Feedback app showing circled frame markup, queued timestamped notes, and AI and human review options" src="assets/vibe-feedback-dark.png" width="100%" />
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

## Review a cut

1. Open a video. Press **N** or click **New note** to pause. To jump, press **G**, enter a time such as `5:21.2` or `321.2` and press **Enter**. Draw on the frame or mark a range with **I** and **O**. Add the note with **Ctrl/Cmd + Enter**.
2. Search your notes or quoted speech. Use the arrows to visit matching frames. In search, press **Enter** to step forward, **Shift + Enter** to go back or **Esc** to clear filters. Mark a fix done once you have checked the new cut.
3. Drop another cut to compare. Pick **v1** or **v2** before drawing. **Side** and **Wipe** use v1 for notes, timing and sound. A note made in **v2** remembers that filename. Jumping to it selects v2 when that cut is loaded.
4. Choose **AI Editor** or **Human Editor** and preview the brief. Search narrows the list. The brief, EDL, CSV and contact sheet cover open notes across the review. Attach any marked frames separately when sending copied text.
5. Export **All notes (.json)** to keep text and marks, including resolved notes. Choose **All notes + frames (.json)** to include actual frame images. Reopen it with **Import notes** and reconnect the video. A review holds up to 500 notes and the import limit is 25 MB.

## Three ways to use it

The app reads the video on your device. Optional dictation uses your host’s speech service. Exported JSON and PNGs can contain frames and private text, so check them before sharing.

Browser recovery holds one review when storage permits. On shared devices, uncheck **Save notes and marked frames in this browser** before loading the video. To remove the saved copy, choose **Clear saved review** and confirm. That keeps the open review, turns off recovery until reload, and leaves videos and downloads untouched. The sample is separate. If another review is saved, export the new review or choose **Replace saved review**. The app warns when recovery skips frames or cannot save. Keep an export before switching projects.

### 1. Open the Live Claude Artifact (Zero Install)
- **Live public link:** **[https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a](https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a)** (listed on [Payton's public Claude profile](https://claude.ai/u/paytonbilodeau))
- **Source & publish guide:** [`app/VibeFeedback.jsx`](app/VibeFeedback.jsx) + [`docs/CLAUDE-ARTIFACT-GUIDE.md`](docs/CLAUDE-ARTIFACT-GUIDE.md)
- Voice and file downloads depend on the host and viewer permissions. For unrestricted local exports, open the offline copy.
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

- **Playback and timing**. Review from `0.5x` to `3x`. Set the timeline to `24`, `25`, `30` or `60` fps before stepping with `[` and `]` or exporting markers. `J` and `L` skip five seconds. Press `K` to loop a marked range and `U` to mute. The local waveform appears when the browser can decode audio and the file is at most 350 MiB.
- **Drop, revise, and restore:** drop a video on the page to open it, then drop the next cut to compare it as v2 without wiping notes. Edit queued note text in place. `Cmd/Ctrl+Z` undoes the last screen mark or restores the last deleted note. A previous review stays in this browser and loads only when you click Restore.
- **Circle directly on the video frame + 1-paste Contact Sheet:** draw circles (`C`), freehand (`P`), boxes (`B`), arrows (`A`), or pins (`M`) right over the paused frame. Drawings hide cleanly as soon as you hit play, and every marked note saves normalized `[0..1]` coordinates, an individual PNG, and a 1-click multi-frame **Contact Sheet (.png)** to paste every circled beat into any AI at once.
- **Voice dictation (`Hold V`):** dictate feedback notes naturally instead of typing. Uses Claude's native dictation inside Claude and browser SpeechRecognition everywhere else.
- **Compare cuts**. Drag the split or focus it and use the arrow keys. Switch views with `\` to flip between v1 and v2. Playback follows the first cut and uses its audio. A shorter v2 stops at its end.
- **Aspect-fitted safe-zone guides:** cycle `9:16` (Instagram Reels / TikTok / YouTube Shorts UI zones) and `16:9` (`90%` title safe) fitted cleanly to the actual video frame.
- **Transcript matching**. Paste SRT, WebVTT or timestamped lines. The app checks the active cue first and falls back to a nearby line when the playhead sits between cues. Check the quote before sending.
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
│   ├── VibeFeedback.jsx                 # React review interface
│   ├── review.mjs                       # Seeking, comparison, search and recovery
│   ├── field-notes.mp4                  # Original sample cut embedded during the build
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
│   ├── review_browser.py              # Offline Chrome checks using the sample video
│   ├── privacy_guard.py                 # Blocks secrets, private paths & competitor leaks
│   └── verify_feedback_artifact.py      # Regression checks on JSX, HTML, skill & docs
└── assets/
    ├── brand/                           # Outlined VF dark/light SVGs, 4K PNGs, macOS icon & palette
    ├── vibe-feedback-dark.png           # High-DPI dark mode screenshot
    └── vibe-feedback-light.png          # High-DPI light mode screenshot
```

If you edit `app/VibeFeedback.jsx`, rebuild the offline zero-CDN HTML bundle and run all checks in two lines:

```bash
npm ci
npm test
```

For the optional browser check, use a Python environment with Playwright and a local Chrome installation. It runs offline against the included sample. It exercises playback, markup, comparison, imports, exports and recovery.

```bash
python3 scripts/review_browser.py
```

See [`docs/CLAUDE-ARTIFACT-GUIDE.md`](docs/CLAUDE-ARTIFACT-GUIDE.md) for step-by-step instructions to publish updates to Claude Explore or install Vibe Feedback as a standalone Claude Desktop app.

---

P.S. Pair Vibe Feedback with **[Vibe Edit](https://github.com/paytonbilodeau/vibe-edit)** (free local AI video editor) and **[Vibe Package](https://github.com/paytonbilodeau/vibe-package)** (free YouTube thumbnail and packaging studio), or grab my free 22-day AI video editing guide at [vibeeditors.com](https://vibeeditors.com).

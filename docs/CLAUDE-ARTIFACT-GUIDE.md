# Vibe Feedback: Claude Artifact, Explore, and Offline App Guide

- **Live Public Claude Artifact:** [https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a](https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a)
- **Self-Contained Offline HTML Bundle:** [`app/index.html`](../app/index.html) (single zero-CDN file, works offline on double-click in any browser)
- **React Source:** [`app/VibeFeedback.jsx`](../app/VibeFeedback.jsx)
- **Reproducible 1-Command Build:** `npm install && npm run build` (runs [`scripts/build_bundle.mjs`](../scripts/build_bundle.mjs))
- **Claude Artifact Permissions to Declare:** `downloads` and `dictation`

Inside Claude Desktop and Claude Web, `VibeFeedback.jsx` automatically uses `window.claude.use("downloads")` for saving annotated frame PNGs and JSON sessions (respecting cancelled dialogs cleanly when `declined` or `rate_limited`) and `window.claude.use("dictation")` for `Hold V` voice feedback. Outside Claude (in any browser via `app/index.html`), it falls back automatically to standard browser downloads and `SpeechRecognition`.

---

## Step 1: Create or Update the Artifact in Claude (`claude.ai` or Claude Desktop)

1. Open [claude.ai](https://claude.ai) (or Claude Desktop) and make sure **Artifacts** is enabled in **Settings -> Capabilities**.
2. Paste the prompt below, followed by the full contents of [`app/VibeFeedback.jsx`](../app/VibeFeedback.jsx) (or provide the GitHub repo URL `https://github.com/paytonbilodeau/vibe-feedback` if Claude has web/repo access):

```text
Render the exact React component from app/VibeFeedback.jsx in https://github.com/paytonbilodeau/vibe-feedback as a single React Artifact titled "Vibe Feedback". Declare both "downloads" and "dictation" artifact capabilities. Do not remove any features, styles, icons, or light/dark theme handling, and do not add any external network or CDN requests.
```

---

## Step 2: Publish or Refresh on Claude Explore

1. Confirm the Artifact renders cleanly in both dark mode and light mode (toggle in the top-right header).
2. Click **Try Sample Review** inside the Artifact to confirm zero-file visitors can immediately test scrubbing, circled markup, safe-zone guides, and 1-click prompt copying.
3. Click **Publish** (top-right of the Artifact panel) -> **Publish & Copy Link** -> enable listing in **Claude Explore** (category: **Creative / Productivity**).
4. Recommended Explore blurb:

```text
Review videos locally at up to 3x speed, pause to stamp exact timecodes or I/O ranges, circle visual fixes right on the frame, toggle 9:16 and 16:9 safe zones, compare v1 vs v2 with a wipe curtain or side-by-side view, dictate notes by voice (Hold V), and copy one clean revision brief plus permanent editing rules to make your AI video editor better every video (or switch cleanly to Human Editor notes). Runs 100% locally in your browser.
```

---

## Step 3: Pin as a Standalone Claude Desktop App

1. Open the published **Vibe Feedback** Artifact inside **Claude Desktop**.
2. Click **Install as App** (or the desktop launcher menu in the Artifact header).
3. Keep it beside your AI coding/editing terminal so you can review any render in seconds and paste the revision brief straight into Claude Code, Codex, Antigravity, Cursor, OpenCode, or Grok Build.

---

## Step 4: Move the Live Share Link Forward After Updates

Republishing an artifact does not automatically move an existing public share URL. Visitors stay on the older pinned version until you advance it:

1. Republish the artifact using the latest `app/VibeFeedback.jsx` or `app/index.html`.
2. Open the artifact's **Share** menu and advance the shared version to the latest build.
3. Open the public URL in a private/signed-out window to confirm visitors see the updated **Vibe Feedback** build.

---

## Running Offline or Rebuilding Locally

No internet connection or local server is required to use the bundled app:

```bash
git clone https://github.com/paytonbilodeau/vibe-feedback.git
cd vibe-feedback
open app/index.html   # macOS (use xdg-open on Linux, start on Windows)
```

If you edit `app/VibeFeedback.jsx`, rebuild `app/index.html` and run all checks in one command:

```bash
npm install
npm run test
```

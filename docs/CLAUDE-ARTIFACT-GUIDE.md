# Vibe Feedback: Claude Artifact, Explore, and Offline App Guide

- **Live Public Claude Artifact:** [https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a](https://claude.ai/artifact/Lz9Db9n4xAwXoZ7UF7V39a) (also on [Payton's public Claude profile](https://claude.ai/u/paytonbilodeau))
- **Self-Contained Offline HTML Bundle:** [`app/index.html`](../app/index.html) (single zero-CDN file, works offline on double-click in any browser)
- **React Source:** [`app/VibeFeedback.jsx`](../app/VibeFeedback.jsx)
- **Reproducible 1-Command Build:** `npm install && npm run build` (runs [`scripts/build_bundle.mjs`](../scripts/build_bundle.mjs))
- **Claude Artifact Permissions to Declare:** `downloads` and `dictation`

Inside Claude Desktop and Claude Web, `VibeFeedback.jsx` uses `window.claude.use("downloads")` to save marked frames, notes, zips and markers (respecting cancelled dialogs when `declined` or `rate_limited`) and `window.claude.use("dictation")` for `Hold V` voice notes. Outside Claude (in any browser via `app/index.html`), it falls back to standard browser downloads and `SpeechRecognition`.

## What works on the Claude page

The page shows a short banner inside Claude: review, draw on frames, copy notes and export files all work there, and the video and notes stay in the browser. Reading notes into edits needs the repo (the skill or Vibe Edit). The banner ends with a **Want more?** setup prompt the visitor can paste into their own AI.

Signed-out visitors may see Claude's own notice that others can see what they submit. That notice is generic to shared artifacts. Vibe Feedback sends no video or note to a server and keeps no shared storage. Signed-out viewers may also have downloads and voice blocked by the host; the page says so in a message and offers to copy text instead.

## Make your own copy

An AI with the skill installed can do this for you ("Make this a page in Claude"): it runs `npm run build` and publishes `app/index.html` as your own artifact when your AI supports artifacts, or opens the local file when it does not.

---

## Step 1: Create or Update the Artifact in Claude (`claude.ai` or Claude Desktop)

1. Open [claude.ai](https://claude.ai) (or Claude Desktop) and make sure **Artifacts** is enabled in **Settings -> Capabilities**.
2. Supply the built `app/index.html`. The React source imports `review.mjs` and `field-notes.mp4`, so a pasted JSX file alone cannot reproduce this app.

```text
Use the attached app/index.html unchanged as the single HTML artifact Vibe Feedback. Keep downloads and dictation available. Test the sample and the AI Editor and Human Editor previews. For updates, retain the existing share link.
```

---

## Step 2: Publish or Refresh on Claude Explore

1. Confirm the Artifact renders cleanly in both dark mode and light mode (toggle in the top-right header).
2. Click **Try sample** inside the Artifact to confirm zero-file visitors can immediately test scrubbing, circled markup, safe-zone guides, and 1-click prompt copying.
3. Click **Publish** (top-right of the Artifact panel) -> **Publish & Copy Link** -> enable listing in **Claude Explore** (category: **Creative / Productivity**).
4. Suggested profile description

```text
Review video cuts at 3x, circle frame fixes, dictate notes, compare v1 vs v2, and copy AI or human prompts. Local video. github.com/paytonbilodeau/vibe-feedback
```

---

## Step 3: Pin as a Standalone Claude Desktop App

1. Open the published **Vibe Feedback** Artifact inside **Claude Desktop**.
2. Click **Install as App** (or the desktop launcher menu in the Artifact header).
3. Keep it beside your AI coding/editing terminal so you can review any render in seconds and paste the revision brief straight into Claude Code, Codex, Antigravity, Cursor, OpenCode, or Grok Build.

---

## Step 4: Move the Live Share Link Forward After Updates

Republishing an artifact does not automatically move an existing public share URL. Visitors stay on the older pinned version until you advance it:

1. Republish the artifact using the latest built `app/index.html`.
2. Open **Share** and check **Profile**. Use **Update to latest version** if offered. Pending review means the listing may still show the previous build.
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

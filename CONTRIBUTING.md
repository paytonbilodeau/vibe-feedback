# Contributing to Vibe Feedback

Contributions that keep video review faster, simpler, or cleaner are welcome.

## Development Setup

```bash
git clone https://github.com/paytonbilodeau/vibe-feedback.git
cd vibe-feedback
npm install
npm run build
```

`npm run build` compiles [`app/VibeFeedback.jsx`](app/VibeFeedback.jsx) and Tailwind styles into the single self-contained offline bundle at [`app/index.html`](app/index.html) with zero external CDN requests.

## Verification

Run the checks locally before opening a pull request:

```bash
npm run build
python3 scripts/privacy_guard.py
python3 scripts/verify_feedback_artifact.py
```

## Scope and Boundaries

- Keep the app zero-CDN and 100% browser-local (no video uploads, no remote scripts, no tracking).
- Keep the output toggle strictly 2-way (**AI Editor | Human Editor**) with no third-party competitor mentions.
- Keep all code MIT-compatible and never commit secrets, personal paths, or private media.

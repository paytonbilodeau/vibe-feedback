#!/usr/bin/env node
/**
 * Build app/index.html from app/VibeFeedback.jsx as a single self-contained,
 * zero-CDN offline HTML bundle for Claude Artifacts and direct browser use.
 *
 * Usage:
 *   npm run build
 *   node scripts/build_bundle.mjs
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const APP_DIR = path.join(ROOT, "app");
const SRC_JSX = path.join(APP_DIR, "VibeFeedback.jsx");
const OUT_HTML = path.join(APP_DIR, "index.html");

// Adaptive dark/light inline SVG favicon (Option A Classic Slanted-Bubble VF mark)
const FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 512 512%22%3E%3Cstyle%3Epath%7Bfill:url(%23l)%7D%40media (prefers-color-scheme:dark)%7Bpath%7Bfill:url(%23d)%7D%7D%3C/style%3E%3Cdefs%3E%3ClinearGradient id=%22d%22 gradientUnits=%22userSpaceOnUse%22 x1=%220%22 y1=%220%22 x2=%220%22 y2=%22304%22%3E%3Cstop offset=%220%22 stop-color=%22%230F583D%22/%3E%3Cstop offset=%220.13%22 stop-color=%22%232C6B54%22/%3E%3Cstop offset=%220.30%22 stop-color=%22%23558774%22/%3E%3Cstop offset=%220.48%22 stop-color=%22%239BB6AB%22/%3E%3Cstop offset=%220.66%22 stop-color=%22%23CDD7D2%22/%3E%3Cstop offset=%220.84%22 stop-color=%22%23E9EAE8%22/%3E%3Cstop offset=%221%22 stop-color=%22%23F2F0EF%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22l%22 gradientUnits=%22userSpaceOnUse%22 x1=%220%22 y1=%220%22 x2=%220%22 y2=%22304%22%3E%3Cstop offset=%220%22 stop-color=%22%230F583D%22/%3E%3Cstop offset=%220.50%22 stop-color=%22%2320634A%22/%3E%3Cstop offset=%221%22 stop-color=%22%234D816E%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cg transform=%22translate(75.85 112.64) scale(0.9432)%22%3E%3Cpath d=%22M0 0 H68.00 L115.52 125.05 L163.04 0 H231.04 L115.52 304.00 Z%22/%3E%3Cpath d=%22M254.57 0.00 H382.00 V74.00 H226.45 Z%22/%3E%3Cpath d=%22M139.05 304.00 L203.27 135.00 Q212.77 110.00 239.00 110.00 H322.00 A28 28 0 0 1 350.00 138.00 V174.00 A28 28 0 0 1 322.00 202.00 H258.00 C236.00 202.00 218.00 226.00 198.00 250.00 L139.05 304.00 Z%22/%3E%3C/g%3E%3C/svg%3E";

const SEARCH_META =
  "Vibe Feedback is a browser-local video review tool built to improve AI video editors, editing styles, and skills. Load any video, scrub at up to 3x, pause to stamp timecodes or mark in and out ranges, circle or draw on the frame, check 9:16 and 16:9 safe zones, compare v1 and v2 with a wipe curtain or side by side, dictate notes with Hold V, and toggle cleanly between AI Editor prompts and Human Editor notes.";

function buildTailwindCss() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vibe-feedback-css-"));
  try {
    const inputCss = path.join(tmpDir, "input.css");
    const outputCss = path.join(tmpDir, "output.css");
    const sourceRel = path.relative(tmpDir, SRC_JSX).replace(/\\/g, "/");
    const twImport = path
      .relative(tmpDir, path.join(ROOT, "node_modules", "tailwindcss", "index.css"))
      .replace(/\\/g, "/");

    fs.writeFileSync(
      inputCss,
      `@import "${twImport}";\n@source "${sourceRel}";\nhtml{background:#000}\nbody{margin:0}\n`,
      "utf8"
    );

    const twBin = path.join(
      ROOT,
      "node_modules",
      ".bin",
      process.platform === "win32" ? "tailwindcss.cmd" : "tailwindcss"
    );

    execFileSync(twBin, ["-i", inputCss, "-o", outputCss, "--minify"], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });

    return fs.readFileSync(outputCss, "utf8").trim();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function buildJsBundle() {
  const result = await esbuild.build({
    stdin: {
      contents: [
        'import React from "react";',
        'import { createRoot } from "react-dom/client";',
        'import VibeFeedback from "./app/VibeFeedback.jsx";',
        'createRoot(document.getElementById("root")).render(React.createElement(VibeFeedback));',
      ].join("\n"),
      resolveDir: ROOT,
      loader: "jsx",
    },
    bundle: true,
    loader: { ".mp4": "dataurl" },
    minify: true,
    format: "iife",
    target: ["es2020"],
    jsx: "automatic",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    write: false,
  });

  if (!result.outputFiles || !result.outputFiles.length) {
    throw new Error("esbuild produced no output bundle");
  }
  return result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
}

async function main() {
  if (!fs.existsSync(SRC_JSX)) {
    throw new Error(`Missing source file: ${SRC_JSX}`);
  }

  const css = buildTailwindCss();
  const js = await buildJsBundle();

  const noFlashScript =
    'try{var th=localStorage.getItem("vibe-feedback-theme")||localStorage.getItem("vibe-edit-feedback-theme");if(th==="light")document.documentElement.style.backgroundColor="#F2F0EF"}catch(e){}';

  const html = [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Vibe Feedback</title>",
    `<link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}">`,
    `<meta name="claude:search" content="${SEARCH_META}">`,
    `<style>${css}</style>`,
    `<script>${noFlashScript}</script>`,
    "</head>",
    "<body>",
    '<div id="root"></div>',
    `<script>${js}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");

  const extTags = html.match(/<(?:script|link)[^>]*(?:src|href)=['"]https?:\/\//gi);
  if (extTags && extTags.length > 0) {
    throw new Error(`External CDN tags detected in generated bundle: ${extTags.join(", ")}`);
  }

  fs.writeFileSync(OUT_HTML, html, "utf8");
  const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
  console.log(`Built ${path.relative(ROOT, OUT_HTML)} (${kb} KB, zero external CDN requests).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fieldNotes from "./field-notes.mp4";
import {
  csvCell, filterNotes, serializeRecovery, parseReviewTime, compareTarget, CATEGORIES, categoryLabel,
  REVIEW_CHECKLIST, TIMELINE_FPS_OPTIONS, normalizeTimelineFps, formatTime, preciseTime, formatSmpte,
  noteNumbers, frameFileName, imageExtension, buildBrief, toVibeNote, fromVibeNote, contactSheetLayout,
  buildZip, dataUrlToBytes, safeFileStem, parseNonNegativeNumber, frameAtTime, adjustRangeEdge,
  parseSrtOrTranscript, canLoopRange, shouldWrapLoop,
} from "./review.mjs";
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Upload,
  Circle,
  Square,
  Pencil,
  ArrowUpRight,
  MapPin,
  Undo2,
  Trash2,
  Copy,
  Check,
  Download,
  Sun,
  Moon,
  Sparkles,
  FileText,
  Columns,
  ShieldCheck,
  Plus,
  X,
  SlidersHorizontal,
  Film,
  Image as ImageIcon,
  BookOpen,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Repeat,
  Frame,
  Keyboard,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  EyeOff,
  ChevronDown,
  LayoutGrid,
  FileSpreadsheet,
  Clapperboard,
  ListChecks,
  FileArchive,
  Braces,
} from "lucide-react";

const QUICK_CHIPS = [
  { label: "Trim dead air", category: "cut", text: "Trim dead air at this join." },
  { label: "Cut breath", category: "cut", text: "Remove audible breath before this phrase." },
  { label: "Fix clipped word", category: "cut", text: "Restore clipped word ending or consonant at this join." },
  { label: "Hold +0.8s", category: "pacing", text: "Hold this beat 0.8s longer so the viewer can read it." },
  { label: "Cut to face", category: "pacing", text: "Return to speaker here once the graphic finishes its point." },
  { label: "Fix safe zone", category: "caption", text: "Move text/graphic inside safe zone away from platform UI bars." },
  { label: "Punch in 1.1x", category: "pacing", text: "Add a subtle 1.1x punch-in cut on this emphasis point." },
  { label: "Lower music", category: "audio", text: "Duck music bed 4 dB further under speech here." },
  { label: "Fix audio pop", category: "audio", text: "Clean edit click/pop with a 15ms audio crossfade." },
];

const EDITOR_MODES = [
  { id: "ai", label: "AI Editor" },
  { id: "human", label: "Human Editor" },
];

const DRAW_TOOLS = [
  { id: "circle", label: "Circle", shortcut: "C", icon: Circle },
  { id: "freehand", label: "Freehand", shortcut: "P", icon: Pencil },
  { id: "box", label: "Box", shortcut: "B", icon: Square },
  { id: "arrow", label: "Arrow", shortcut: "A", icon: ArrowUpRight },
  { id: "point", label: "Pin", shortcut: "M", icon: MapPin },
];

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

const MARK_COLORS = ["#72DFA5", "#FF4D4D", "#FBBF24", "#FFFFFF"];

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const MAX_IMPORT_NOTES = 500;
const MAX_IMPORT_PNG_CHARS = 6 * 1024 * 1024;
const MAX_WAVEFORM_FILE_BYTES = 350 * 1024 * 1024;

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const VALID_MARK_KINDS = new Set(DRAW_TOOLS.map((t) => t.id));
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const RESOLVE_MARKER_COLORS = {
  cut: "ResolveColorMint",
  pacing: "ResolveColorGreen",
  audio: "ResolveColorCyan",
  color: "ResolveColorYellow",
  motion: "ResolveColorBlue",
  caption: "ResolveColorPink",
  style: "ResolveColorPurple",
  other: "ResolveColorCream",
};

const SESSION_STORAGE_KEY = "vibe-feedback-session";
const SESSION_JSON_LIMIT = 4500000;
const FRAME_QUALITY = 0.9;

const WANT_MORE_PROMPT = `Set up Vibe Feedback from https://github.com/paytonbilodeau/vibe-feedback for me.
Install its skills and connect it to this AI, then run its sample so I can see it work.
Tell me each step in plain words and stop if something needs my approval.`;

// Marked frames save as JPEG: small enough for browser recovery and exports, and every editor and AI can open it.
function encodeFrame(canvas) {
  return canvas.toDataURL("image/jpeg", FRAME_QUALITY);
}

function sanitizeImportedMarks(rawMarks) {
  if (!Array.isArray(rawMarks)) return [];
  const clean = [];
  for (const m of rawMarks.slice(0, 50)) {
    if (!m || typeof m !== "object") continue;
    const kind = VALID_MARK_KINDS.has(m.kind) ? m.kind : null;
    if (!kind || !Array.isArray(m.points) || !m.points.length) continue;
    const pts = [];
    for (const p of m.points.slice(0, 500)) {
      if (!p || typeof p !== "object") continue;
      const x = Number(p.x);
      const y = Number(p.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      pts.push({
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
      });
    }
    if (!pts.length) continue;
    const color =
      typeof m.color === "string" && SAFE_HEX_COLOR_RE.test(m.color) ? m.color : "#72DFA5";
    clean.push({
      id: typeof m.id === "string" && m.id.trim() ? m.id.slice(0, 64) : `mark-${clean.length}`,
      kind,
      color,
      points: pts,
    });
  }
  return clean;
}

function sanitizeImportedNote(raw, idx, usedIds) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rawTs = parseNonNegativeNumber(raw.timestampSec);
  if (rawTs === null) return null;
  if (!(typeof raw.text === "string" && raw.text.trim()) && !sanitizeImportedMarks(raw.marks).length) return null;
  const timestampSec = Number(rawTs.toFixed(6));
  const rawEnd = parseNonNegativeNumber(raw.endTimestampSec);
  const endTimestampSec =
    rawEnd !== null && rawEnd > timestampSec
      ? Number(rawEnd.toFixed(6))
      : null;
  const rawMarked = parseNonNegativeNumber(raw.markedAtSec);

  let id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim().slice(0, 80)
      : `imported-${Date.now()}-${idx}`;
  while (usedIds.has(id)) {
    id = `${id}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
  }
  usedIds.add(id);

  const category = VALID_CATEGORY_IDS.has(raw.category) ? raw.category : "other";
  const text =
    typeof raw.text === "string" && raw.text.trim()
      ? raw.text.trim().slice(0, 2000)
      : "Imported note";
  const spokenQuote =
    typeof raw.spokenQuote === "string" && raw.spokenQuote.trim()
      ? raw.spokenQuote.trim().slice(0, 500)
      : undefined;

  // Strictly block external URLs, SVG, or script schemes inside imported annotatedPng
  const annotatedPng =
    typeof raw.annotatedPng === "string" &&
    raw.annotatedPng.length <= MAX_IMPORT_PNG_CHARS &&
    SAFE_DATA_IMAGE_RE.test(raw.annotatedPng)
      ? raw.annotatedPng
      : null;

  let bikeMethod = null;
  if (raw.bikeMethod && typeof raw.bikeMethod === "object") {
    const whatFailed =
      typeof raw.bikeMethod.whatFailed === "string"
        ? raw.bikeMethod.whatFailed.trim().slice(0, 600)
        : "";
    const whyItHurts =
      typeof raw.bikeMethod.whyItHurts === "string"
        ? raw.bikeMethod.whyItHurts.trim().slice(0, 600)
        : "";
    const invariantRule =
      typeof raw.bikeMethod.invariantRule === "string"
        ? raw.bikeMethod.invariantRule.trim().slice(0, 600)
        : "";
    if (whatFailed || whyItHurts || invariantRule) {
      bikeMethod = { whatFailed, whyItHurts, invariantRule };
    }
  }

  return {
    id,
    timestampSec,
    endTimestampSec,
    ...(rawMarked !== null ? { markedAtSec: Number(rawMarked.toFixed(6)) } : {}),
    spokenQuote,
    category,
    text,
    sourceCut: typeof raw.sourceCut === "string" ? raw.sourceCut.replace(/[\r\n|]/g, " ").slice(0, 255) : undefined,
    marks: sanitizeImportedMarks(raw.marks),
    annotatedPng,
    bikeMethod,
    promotedToRule: Boolean(raw.promotedToRule),
    resolved: Boolean(raw.resolved),
    createdAt:
      typeof raw.createdAt === "string" && raw.createdAt.length <= 40
        ? raw.createdAt
        : new Date().toISOString(),
  };
}

function buildResolveEdl(notesList, videoTitle, fps = 30, videoName = "") {
  const rate = normalizeTimelineFps(fps);
  const cleanTitle = String(videoTitle || "Vibe Feedback Markers")
    .replace(/[^\w .-]/g, "")
    .trim()
    .slice(0, 64) || "Vibe Feedback Markers";
  const lines = [`TITLE: ${cleanTitle}`, "FCM: NON-DROP FRAME", ""];
  notesList.forEach((n, idx) => {
    const num = String(idx + 1).padStart(3, "0");
    const startTc = formatSmpte(n.timestampSec, rate, 1);
    const durFrames =
      n.endTimestampSec && n.endTimestampSec > n.timestampSec
        ? Math.max(1, Math.round((n.endTimestampSec - n.timestampSec) * rate))
        : 1;
    const endTc = formatSmpte(n.timestampSec + durFrames / rate, rate, 1);
    const color = RESOLVE_MARKER_COLORS[n.category] || "ResolveColorMint";
    const safeNote = String(n.text || "")
      .replace(/[\r\n|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
    const safeQuote = n.spokenQuote
      ? ` "${String(n.spokenQuote).replace(/[\r\n|]+/g, " ").trim().slice(0, 80)}"`
      : "";
    const source = n.sourceCut && n.sourceCut !== videoName
      ? ` [${n.sourceCut.replace(/[\r\n|]/g, " ").slice(0, 80)}]` : "";
    const label = `[${categoryLabel(n.category)}]${source} ${safeNote}${safeQuote}`;
    lines.push(`${num}  001      V     C        ${startTc} ${endTc} ${startTc} ${endTc}`);
    lines.push(` |C:${color} |M:${label} |D:${durFrames}`);
    lines.push("");
  });
  return lines.join("\n");
}

function buildMarkersCsv(notesList, fps = 30, numbers = null) {
  const rate = normalizeTimelineFps(fps);
  const header = [
    "Index",
    "Timecode",
    "End",
    "Seconds",
    "Category",
    "Status",
    "Spoken Quote",
    "Note",
    "Rule",
    "SMPTE",
    "End SMPTE",
    "FPS",
    "Source cut",
  ];
  const rows = [header.join(",")];
  notesList.forEach((n, idx) => {
    const ruleText = n.promotedToRule ? n.bikeMethod?.invariantRule || n.text : "";
    rows.push(
      [
        numbers?.get(n.id) ?? idx + 1,
        preciseTime(n.timestampSec),
        n.endTimestampSec ? preciseTime(n.endTimestampSec) : "",
        Number(n.timestampSec || 0).toFixed(6),
        categoryLabel(n.category),
        n.resolved ? "Resolved" : "Open",
        n.spokenQuote || "",
        n.text || "",
        ruleText,
        formatSmpte(n.timestampSec, rate, 1),
        n.endTimestampSec ? formatSmpte(n.endTimestampSec, rate, 1) : "",
        rate,
        n.sourceCut || "",
      ]
        .map(csvCell)
        .join(",")
    );
  });
  return rows.join("\n");
}

async function buildContactSheetPng(notesList, videoTitle, numbers = noteNumbers(notesList)) {
  const items = notesList.filter((n) => Boolean(n.annotatedPng));
  if (!items.length) return null;

  const loadImage = (src) =>
    new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const loaded = await Promise.all(items.map(async (note) => ({ note, img: await loadImage(note.annotatedPng) })));
  const valid = loaded.filter((x) => x.img);
  if (!valid.length) return null;

  const firstRatio = valid[0].img.naturalWidth / Math.max(1, valid[0].img.naturalHeight);
  const { cols, tileW, imgH } = contactSheetLayout(firstRatio, valid.length);
  const rows = Math.ceil(valid.length / cols);
  const pad = 28;
  const gap = 20;
  const headerH = 66;
  const captionH = 92;
  const tileH = imgH + captionH;

  const sheetW = Math.max(520, pad * 2 + cols * tileW + (cols - 1) * gap);
  const sheetH = pad * 2 + headerH + rows * tileH + (rows - 1) * gap;

  const canvas = document.createElement("canvas");
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#080A09";
  ctx.fillRect(0, 0, sheetW, sheetH);

  const fit = (text, maxW) => {
    let s = String(text || "");
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(`${s}...`).width > maxW) s = s.slice(0, -1);
    return `${s}...`;
  };

  // Header
  ctx.fillStyle = "#72DFA5";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Vibe Feedback contact sheet", pad, pad + 26);
  ctx.fillStyle = "#9CA8A1";
  ctx.font = "500 14px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(
    fit(`${videoTitle || "Current cut"}  |  ${valid.length} marked ${valid.length === 1 ? "frame" : "frames"}`, sheetW - pad * 2),
    pad,
    pad + 50
  );

  const drawWrapped = (text, x, y, maxW, lineH, maxLines) => {
    const words = String(text || "").split(/\s+/);
    let line = "";
    let lineCount = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lineCount += 1;
        if (lineCount >= maxLines) {
          ctx.fillText(`${line.slice(0, Math.max(1, line.length - 1))}...`, x, y + (lineCount - 1) * lineH);
          return;
        }
        ctx.fillText(line, x, y + (lineCount - 1) * lineH);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line && lineCount < maxLines) {
      ctx.fillText(line, x, y + lineCount * lineH);
    }
  };

  valid.forEach(({ note, img }, pos) => {
    const c = pos % cols;
    const r = Math.floor(pos / cols);
    const x = pad + c * (tileW + gap);
    const y = pad + headerH + r * (tileH + gap);

    ctx.fillStyle = "#111413";
    ctx.strokeStyle = "#2A332F";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, tileW, tileH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, tileW - 2, imgH, [11, 11, 0, 0]);
    ctx.clip();
    ctx.fillStyle = "#000000";
    ctx.fillRect(x + 1, y + 1, tileW - 2, imgH);
    const scale = Math.min((tileW - 2) / img.naturalWidth, imgH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + 1 + (tileW - 2 - dw) / 2, y + 1 + (imgH - dh) / 2, dw, dh);
    ctx.restore();

    const span = note.endTimestampSec
      ? `${preciseTime(note.timestampSec)} -> ${preciseTime(note.endTimestampSec)}`
      : preciseTime(note.timestampSec);
    ctx.fillStyle = "#72DFA5";
    ctx.font = "700 13px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(fit(`#${numbers.get(note.id) ?? pos + 1}  ${span}  ${categoryLabel(note.category)}`, tileW - 28), x + 14, y + imgH + 22);
    let textY = y + imgH + 44;
    if (note.sourceCut && note.sourceCut !== videoTitle) {
      ctx.fillStyle = "#9CA8A1";
      ctx.font = "500 12px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(fit(`On ${note.sourceCut}`, tileW - 28), x + 14, textY - 3);
      textY += 16;
    }
    ctx.fillStyle = "#F2F0EF";
    ctx.font = "500 14px system-ui, -apple-system, sans-serif";
    drawWrapped(note.text, x + 14, textY, tileW - 28, 19, textY > y + imgH + 44 ? 2 : 3);
  });

  return canvas.toDataURL("image/jpeg", FRAME_QUALITY);
}

// Decode one frame before releasing the current cut, transcript and markup.
function canReplaceVideo(url) {
  return new Promise(resolve => {
    const probe = document.createElement("video");
    const timer = setTimeout(() => finish(false), 15000);
    const finish = ok => {
      clearTimeout(timer);
      probe.onloadeddata = probe.onerror = null;
      probe.removeAttribute("src");
      probe.load();
      resolve(ok);
    };
    probe.muted = true;
    probe.playsInline = true;
    probe.onloadeddata = () => finish(probe.videoWidth > 0 && probe.videoHeight > 0);
    probe.onerror = () => finish(false);
    probe.src = url;
  });
}

async function decodeAudioWaveformPeaks(file, bars = 180) {
  if (!file || typeof file.arrayBuffer !== "function" || file.size > MAX_WAVEFORM_FILE_BYTES) {
    return null;
  }
  const AudioCtx =
    typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AudioCtx) return null;
  let ctx = null;
  try {
    const buf = await file.arrayBuffer();
    ctx = new AudioCtx();
    const audioBuf = await ctx.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    if (!ch || !ch.length) return null;
    const step = Math.max(1, Math.floor(ch.length / bars));
    const peaks = new Array(bars);
    let maxPeak = 0.001;
    for (let i = 0; i < bars; i++) {
      const start = i * step;
      const end = Math.min(ch.length, start + step);
      let peak = 0;
      // Sample with stride on long tracks to keep decode snappy
      const stride = Math.max(1, Math.floor((end - start) / 128));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(ch[j]);
        if (v > peak) peak = v;
      }
      peaks[i] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }
    return peaks.map((p) => Math.max(0.06, Math.min(1, p / maxPeak)));
  } catch {
    return null;
  } finally {
    if (ctx && typeof ctx.close === "function") {
      ctx.close().catch(() => {});
    }
  }
}

function findQuoteAtTime(entries, sec) {
  if (!entries.length) return "";
  const exact = entries.find((e) => sec >= e.start && sec < e.end);
  if (exact) return exact.text;
  let closest = entries[0];
  let bestDist = Math.abs(sec - entries[0].start);
  for (const e of entries) {
    const d = Math.min(Math.abs(sec - e.start), Math.abs(sec - e.end));
    if (d < bestDist) {
      bestDist = d;
      closest = e;
    }
  }
  return bestDist <= 3.5 ? closest.text : "";
}

function drawMarkOnContext(ctx, mark, width, height) {
  if (!mark.points || !mark.points.length) return;
  ctx.save();
  ctx.strokeStyle = mark.color || "#72DFA5";
  ctx.fillStyle = mark.color || "#72DFA5";
  ctx.lineWidth = Math.max(2.5, width * 0.0045);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 6;

  if (mark.kind === "freehand") {
    ctx.beginPath();
    mark.points.forEach((pt, idx) => {
      const px = pt.x * width;
      const py = pt.y * height;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  } else if (mark.kind === "circle" && mark.points.length >= 2) {
    const a = mark.points[0];
    const b = mark.points[mark.points.length - 1];
    const cx = ((a.x + b.x) / 2) * width;
    const cy = ((a.y + b.y) / 2) * height;
    const rx = Math.max(6, (Math.abs(b.x - a.x) / 2) * width);
    const ry = Math.max(6, (Math.abs(b.y - a.y) / 2) * height);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (mark.kind === "box" && mark.points.length >= 2) {
    const a = mark.points[0];
    const b = mark.points[mark.points.length - 1];
    const x = Math.min(a.x, b.x) * width;
    const y = Math.min(a.y, b.y) * height;
    const w = Math.abs(b.x - a.x) * width;
    const h = Math.abs(b.y - a.y) * height;
    ctx.strokeRect(x, y, w, h);
  } else if (mark.kind === "arrow" && mark.points.length >= 2) {
    const a = mark.points[0];
    const b = mark.points[mark.points.length - 1];
    const x1 = a.x * width;
    const y1 = a.y * height;
    const x2 = b.x * width;
    const y2 = b.y * height;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(12, width * 0.02);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  } else if (mark.kind === "point") {
    const p = mark.points[0];
    const x = p.x * width;
    const y = p.y * height;
    const r = Math.max(6, width * 0.009);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Redraw an image data URL as a PNG blob (the clipboard accepts PNG only).
function toPngBlob(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG conversion failed"))), "image/png");
    };
    img.onerror = () => reject(new Error("Frame could not be read"));
    img.src = dataUrl;
  });
}

// Claude artifact downloads capability. Resolves to null outside Claude (or when
// the viewer cannot save), in which case a standard anchor download is used.
let claudeDownloadsPromise = null;
function isInsideClaudeArtifactHost() {
  try {
    return Boolean(typeof window !== "undefined" && window.claude && typeof window.claude.use === "function");
  } catch {
    return false;
  }
}

function getClaudeDownloads() {
  if (!claudeDownloadsPromise) {
    try {
      const host = typeof window !== "undefined" ? window.claude : null;
      claudeDownloadsPromise =
        host && typeof host.use === "function"
          ? Promise.resolve(host.use("downloads")).catch(() => null)
          : Promise.resolve(null);
    } catch {
      claudeDownloadsPromise = Promise.resolve(null);
    }
  }
  return claudeDownloadsPromise;
}

function anchorDownload(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
}

async function saveViaClaudeOrAnchor(filename, data, makeHref) {
  const downloads = await getClaudeDownloads();
  if (downloads) {
    try {
      await downloads.save({ filename, data });
      return "saved";
    } catch (err) {
      return (err && err.code) || "unavailable";
    }
  }
  if (isInsideClaudeArtifactHost()) {
    return "unavailable";
  }
  const { href, revoke } = makeHref();
  anchorDownload(href, filename);
  if (revoke) setTimeout(revoke, 1000);
  return "anchor";
}

function VibeMark({ dark }) {
  const gradId = dark ? "vf-mark-dark" : "vf-mark-light";
  return (
    <svg viewBox="0 0 512 512" className="w-7 h-7 shrink-0" aria-label="Vibe Feedback">
      <defs>
        {dark ? (
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="304">
            <stop offset="0" stopColor="#0F583D" />
            <stop offset="0.13" stopColor="#2C6B54" />
            <stop offset="0.30" stopColor="#558774" />
            <stop offset="0.48" stopColor="#9BB6AB" />
            <stop offset="0.66" stopColor="#CDD7D2" />
            <stop offset="0.84" stopColor="#E9EAE8" />
            <stop offset="1" stopColor="#F2F0EF" />
          </linearGradient>
        ) : (
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="304">
            <stop offset="0" stopColor="#0F583D" />
            <stop offset="0.50" stopColor="#20634A" />
            <stop offset="1" stopColor="#4D816E" />
          </linearGradient>
        )}
      </defs>
      <g transform="translate(75.85 112.64) scale(0.9432)">
        <path d="M0 0 H68.00 L115.52 125.05 L163.04 0 H231.04 L115.52 304.00 Z" fill={`url(#${gradId})`} />
        <path d="M254.57 0.00 H382.00 V74.00 H226.45 Z" fill={`url(#${gradId})`} />
        <path d="M139.05 304.00 L203.27 135.00 Q212.77 110.00 239.00 110.00 H322.00 A28 28 0 0 1 350.00 138.00 V174.00 A28 28 0 0 1 322.00 202.00 H258.00 C236.00 202.00 218.00 226.00 198.00 250.00 L139.05 304.00 Z" fill={`url(#${gradId})`} />
      </g>
    </svg>
  );
}

// The page does the review. The repo lets the user's own AI read the notes and make the edits.
function WantMore({ t, copyText, copiedId }) {
  return (
    <details className="mt-1.5">
      <summary className={`cursor-pointer ${t.mintText}`}>Want more? Set it up in your own AI</summary>
      <p className={`mt-2 ${t.muted}`}>Paste this into Claude Code, Codex, Cursor or any AI that can run commands:</p>
      <pre className={`mt-1.5 rounded-lg border p-2.5 text-[11px] font-mono whitespace-pre-wrap ${t.surfaceAlt}`}>{WANT_MORE_PROMPT}</pre>
      <button type="button" onClick={() => copyText(WANT_MORE_PROMPT, "want-more")}
        className={`mt-1.5 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${t.chip}`}>
        {copiedId === "want-more" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
        {copiedId === "want-more" ? "Copied" : "Copy setup prompt"}
      </button>
    </details>
  );
}

const NO_MARKS = [];
const SAMPLE_GOAL = "Keep the opening calm and let the title breathe.";

export default function VibeFeedback() {
  const [session, setSession] = useState(0);
  // The sample resets review content, never the decision to store private frames.
  const [remember, setRemember] = useState(true);
  return <Review key={session} remember={remember} setRemember={setRemember} exitSample={() => setSession(v => v + 1)} />;
}

function Review({exitSample, remember, setRemember}) {
  // Read the saved theme before the first paint so light-mode users never see a dark flash
  const [dark, setDark] = useState(() => {
    try {
      const saved =
        window.localStorage.getItem("vibe-feedback-theme") ||
        window.localStorage.getItem("vibe-edit-feedback-theme");
      return saved !== "light";
    } catch {
      return true; // Sandbox may block storage; keep default dark
    }
  });
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoName, setVideoName] = useState("");
  const [compareUrl, setCompareUrl] = useState(null);
  const [compareName, setCompareName] = useState("");
  const [compareView, setCompareView] = useState("single"); // "single" | "side" | "wipe"
  const [flipToV2, setFlipToV2] = useState(false);
  const [compareRatio, setCompareRatio] = useState(null);
  const [compareDuration, setCompareDuration] = useState(0);
  const [compareSize, setCompareSize] = useState(null);
  const currentView = compareView === "single" ? (flipToV2 ? "v2" : "v1") : compareView;
  const sourceCut = currentView === "v2" && compareUrl ? compareName : videoName;
  const [wipePct, setWipePct] = useState(50);
  const [isDraggingWipe, setIsDraggingWipe] = useState(false);
  const [safeGuide, setSafeGuide] = useState("off"); // "off" | "9:16" | "16:9"

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [videoMeta, setVideoMeta] = useState({ width: 0, height: 0 });

  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcriptRaw, setTranscriptRaw] = useState("");
  const transcriptEntries = useMemo(() => parseSrtOrTranscript(transcriptRaw), [transcriptRaw]);

  // Drawing state
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [activeTool, setActiveTool] = useState("circle");
  const [activeColor, setActiveColor] = useState("#72DFA5");
  const [draftMarks, setDraftMarks] = useState([]);
  const [isDrawing, setIsDrawing] = useState(false);

  // Composer state
  const [noteText, setNoteText] = useState("");
  const [noteCategory, setNoteCategory] = useState("other");
  const [rangeStartSec, setRangeStartSec] = useState(null);
  const [rangeEndSec, setRangeEndSec] = useState(null);
  const [draggingRangeEdge, setDraggingRangeEdge] = useState(null);
  const scrubberRef = useRef(null);
  const [bikeOpen, setBikeOpen] = useState(false);
  const [bikeFailed, setBikeFailed] = useState("");
  const [bikeWhy, setBikeWhy] = useState("");
  const [bikeRule, setBikeRule] = useState("");
  const [projectGoal, setProjectGoal] = useState("");

  // Stored notes & UI feedback
  const [notes, setNotes] = useState([]);
  const [hideResolved, setHideResolved] = useState(false);
  const [hoveredPinId, setHoveredPinId] = useState(null);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [waveformPeaks, setWaveformPeaks] = useState(null);
  const [waveformNote, setWaveformNote] = useState("");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [inClaude] = useState(() => isInsideClaudeArtifactHost());
  const [bannerOpen, setBannerOpen] = useState(true);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [activePromptTab, setActivePromptTab] = useState("feedback");
  const [editorMode, setEditorMode] = useState("ai");
  const [copiedId, setCopiedId] = useState(null);
  const [sample, setSample] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [saveHint, setSaveHint] = useState("");
  const clearDialog = useRef(null);
  const displayedRecovery = useRef(null);
  const clearCandidate = useRef(null);
  const [recoveryConflict, setRecoveryConflict] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [undoVisible, setUndoVisible] = useState(false);
  const swapDialog = useRef(null);
  useEffect(() => {
    if (pendingFile) swapDialog.current?.showModal();
  }, [pendingFile]);
  const savedHere = useRef(null);
  const empty = !videoUrl && !notes.length;
  const [statusToast, setStatusToast] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [timelineFps, setTimelineFps] = useState(30);
  const [isMuted, setIsMuted] = useState(false);
  const [loopRange, setLoopRange] = useState(false);
  const [fileDrag, setFileDrag] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [savedSessionCount, setSavedSessionCount] = useState(0);

  const videoRef = useRef(null);
  const compareVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const wipeStageRef = useRef(null);
  const noteInputRef = useRef(null);
  const jumpRef = useRef(null);
  const [jumpTime, setJumpTime] = useState(null);
  const [jumpError, setJumpError] = useState(false);
  const recognitionRef = useRef(null);
  const importJsonRef = useRef(null);
  const exportMenuRef = useRef(null);
  const videoUrlRef = useRef(null);
  const compareUrlRef = useRef(null);
  const waveformJobRef = useRef(0);
  const replacementRef = useRef({});
  // Claude artifact dictation capability: "pending" until resolved, then the namespace or null
  const claudeDictationRef = useRef("pending");
  const undoNoteRef = useRef(null);
  const dragDepthRef = useRef(0);
  const cancelEditRef = useRef(false);
  const rangeFromNoteRef = useRef(false);
  const pointerButtonRef = useRef(null);

  // Keep refs updated and revoke multi-GB blob URLs cleanly on unmount
  useEffect(() => {
    videoUrlRef.current = videoUrl;
  }, [videoUrl]);

  useEffect(() => {
    compareUrlRef.current = compareUrl;
  }, [compareUrl]);

  useEffect(() => {
    return () => {
      replacementRef.current = {};
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (compareUrlRef.current) URL.revokeObjectURL(compareUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [exportMenuOpen]);

  // Keep the page background behind the app in step with the theme (no dark edges on overscroll in light mode)
  useEffect(() => {
    try {
      document.documentElement.style.backgroundColor = dark ? "#000000" : "#F2F0EF";
    } catch {
      // Ignore
    }
  }, [dark]);

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("vibe-feedback-theme", next ? "dark" : "light");
      } catch {
        // Ignore in sandbox
      }
      return next;
    });
  };

  // Show existing markup only at the reviewed frame. Never attach it to a new note.
  const selected = notes.find(n => n.id === activeNoteId);
  const selectedFrameSec = selected ? selected.markedAtSec ?? selected.timestampSec : 0;
  const previewMarks = selected && (!selected.sourceCut || selected.sourceCut === sourceCut)
    && Math.abs(selectedFrameSec - currentTime) <= 1 / timelineFps
    ? selected.marks || NO_MARKS : NO_MARKS;

  // Redraw overlay canvas whenever draftMarks change or resize occurs
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const mark of (draftMarks.length ? draftMarks : previewMarks)) {
      drawMarkOnContext(ctx, mark, canvas.width, canvas.height);
    }
  }, [draftMarks, previewMarks]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas, videoUrl, compareView, flipToV2, videoMeta]);

  useEffect(() => {
    const onResize = () => redrawCanvas();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [redrawCanvas]);

  const syncCompare = useCallback((time, playing) => {
    const cv = compareVideoRef.current;
    if (!cv) return;
    const target = compareTarget(time, cv.duration, playing);
    if (!target) return;
    if (!target.play && !cv.paused) cv.pause();
    if (Math.abs(cv.currentTime - target.time) > (target.play ? 0.08 : 0.001)) {
      cv.currentTime = target.time;
    }
    if (cv.playbackRate !== playbackRate) cv.playbackRate = playbackRate;
    if (target.play && cv.paused) cv.play().catch(() => {});
  }, [playbackRate]);

  // Correct drift on media events. Paused reviews require no animation loop.
  useEffect(() => {
    const v = videoRef.current, cv = compareVideoRef.current;
    if (!compareUrl || !v || !cv) return;
    const sync = () => syncCompare(v.currentTime, !v.paused && !v.seeking && !v.ended);
    const events = ["playing", "timeupdate", "pause", "seeking", "seeked", "ended"];
    for (const type of events) v.addEventListener(type, sync);
    cv.addEventListener("loadeddata", sync);
    sync();
    return () => {
      for (const type of events) v.removeEventListener(type, sync);
      cv.removeEventListener("loadeddata", sync);
    };
  }, [compareUrl, syncCompare]);

  // timeupdate is too coarse for a 1-frame loop, so wrap on animation frames while looping.
  useEffect(() => {
    if (!loopRange) return undefined;
    let frame = 0;
    const tick = () => {
      const node = videoRef.current;
      if (
        node &&
        !node.paused &&
        shouldWrapLoop(node.currentTime, rangeStartSec, rangeEndSec, timelineFps)
      ) {
        node.currentTime = rangeStartSec;
        setCurrentTime(rangeStartSec);
        syncCompare(rangeStartSec, true);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loopRange, rangeStartSec, rangeEndSec, timelineFps, syncCompare]);

  const pauseForNote = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setCurrentTime(v.currentTime);
    syncCompare(v.currentTime, false);
  }, [syncCompare]);

  // Short confirmations clear quickly; longer messages and anything with an action stay long enough to read.
  const flashToast = useCallback((msg, action = null) => {
    const toast = {msg, action};
    setStatusToast(toast);
    const ms = action ? 8000 : Math.min(8000, Math.max(3000, String(msg).length * 70));
    setTimeout(() => setStatusToast((curr) => (curr === toast ? null : curr)), ms);
  }, []);

  const hasPendingMarks = useCallback(() => {
    if (!draftMarks.length) return false;
    flashToast("Add your note or clear the marks before moving to another frame.");
    return true;
  }, [draftMarks.length, flashToast]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || !videoUrl || hasPendingMarks()) return;
    if (v.paused) {
      setDrawEnabled(false);
      v.playbackRate = playbackRate;
      v.play().catch(() => {});
      syncCompare(v.currentTime, true);
    } else {
      v.pause();
      syncCompare(v.currentTime, false);
    }
  }, [videoUrl, playbackRate, syncCompare, hasPendingMarks]);

  const seekTo = useCallback(
    (sec) => {
      const v = videoRef.current;
      if (!v || hasPendingMarks()) return;
      const clamped = Math.max(0, Math.min(duration || 0, sec));
      v.currentTime = clamped;
      setCurrentTime(clamped);
      syncCompare(clamped, !v.paused);
    },
    [duration, syncCompare, hasPendingMarks]
  );

  const stepFrame = useCallback(
    (deltaFrames) => {
      const v = videoRef.current;
      if (!v) return;
      if (!v.paused) {
        v.pause();
        syncCompare(v.currentTime, false);
      }
      seekTo(v.currentTime + deltaFrames / timelineFps);
    },
    [seekTo, syncCompare, timelineFps]
  );

  const setSpeed = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    if (compareVideoRef.current) compareVideoRef.current.playbackRate = rate;
  };

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = isMuted;
  }, [isMuted, videoUrl]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw || raw.length > SESSION_JSON_LIMIT + 500000) return;
      const parsed = JSON.parse(raw);
      const count = Array.isArray(parsed?.notes) ? parsed.notes.length : 0;
      if (count > 0) {
        displayedRecovery.current = raw;
        setSavedSessionCount(count);
      }
    } catch {
      // Ignore a missing or unreadable local session.
    }
  }, []);

  useEffect(() => {
    if (sample) return;
    if (!remember) {
      setSaveHint("");
      setRecoveryConflict(null);
      return;
    }
    try {
      if (!notes.length) {
        if (savedHere.current && window.localStorage.getItem(SESSION_STORAGE_KEY) === savedHere.current) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
          savedHere.current = displayedRecovery.current = null;
          setSavedSessionCount(0);
        }
        setSaveHint("");
        setRecoveryConflict(null);
        return;
      }
      const payload = {
        schemaVersion: "1.2.0", savedAt: new Date().toISOString(),
        timelineFps, projectGoal, videoName, notes,
      };
      const {json, partial} = serializeRecovery(payload, SESSION_JSON_LIMIT);
      if (!json) throw new Error("Review exceeds browser storage");
      const current = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (current !== savedHere.current) {
        setRecoveryConflict({current});
        setSaveHint("");
        return;
      }
      setRecoveryConflict(null);
      window.localStorage.setItem(SESSION_STORAGE_KEY, json);
      savedHere.current = displayedRecovery.current = json;
      setSavedSessionCount(notes.length);
      setSaveHint(partial ? "Recovery excludes frames. Export Notes with frames (.json) to keep them." : "Saved in this browser");
    } catch {
      setSaveHint("Not saved. Export JSON before leaving.");
    }
  }, [notes, projectGoal, timelineFps, videoName, sample, remember]);

  // Inside Claude, the browser's own SpeechRecognition cannot reach the microphone, so use
  // Claude's dictation capability there. Outside Claude, fall back to SpeechRecognition.
  useEffect(() => {
    if (!isInsideClaudeArtifactHost()) {
      claudeDictationRef.current = null;
      return undefined;
    }
    let cancelled = false;
    let unsubs = [];
    Promise.resolve(window.claude.use("dictation"))
      .catch(() => null)
      .then((d) => {
        if (cancelled) return;
        claudeDictationRef.current = d || null;
        if (!d) return;
        unsubs = [
          d.onFinal(({ text }) => {
            if (!text) return;
            setNoteText((prev) => {
              if (!prev) return text.trimStart();
              return /\s$/.test(prev) || /^\s/.test(text) ? prev + text : `${prev} ${text}`;
            });
          }),
          d.onState(({ state, reason }) => {
            setIsDictating(state !== "idle");
            if (state !== "idle") return;
            if (reason === "not_granted") {
              flashToast("Dictation is off for this artifact. Allow it in the artifact's Permissions menu.");
            } else if (reason === "unavailable") {
              flashToast("Voice dictation isn't available in this viewer.");
            } else if (reason === "rate_limited") {
              flashToast("Dictation is busy. Try again in a moment.");
            } else if (reason === "upstream_error") {
              flashToast("Dictation stopped unexpectedly. Try again.");
            }
          }),
        ];
      });
    return () => {
      cancelled = true;
      unsubs.forEach((off) => {
        try {
          off();
        } catch {
          // Ignore
        }
      });
    };
  }, [flashToast]);

  const stopDictation = useCallback(() => {
    const claudeDictation = claudeDictationRef.current;
    if (claudeDictation && claudeDictation !== "pending") {
      claudeDictation.stop().catch(() => {});
      return;
    }
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop race
      }
      recognitionRef.current = null;
    }
    setIsDictating(false);
  }, []);

  const startDictation = useCallback(() => {
    const claudeDictation = claudeDictationRef.current;
    if (claudeDictation === "pending") {
      flashToast("Voice dictation is still loading. Try again in a moment.");
      return;
    }
    if (claudeDictation) {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        syncCompare(videoRef.current.currentTime, false);
      }
      // Must be called synchronously from the click or key press, before anything is awaited
      claudeDictation
        .start()
        .then(() => noteInputRef.current?.focus())
        .catch((err) => {
          const code = err && err.code;
          if (code === "not_granted") {
            flashToast("Dictation is off for this artifact. Allow it in the artifact's Permissions menu.");
          } else if (code === "unavailable") {
            flashToast("Voice dictation isn't available in this viewer.");
          } else if (code === "rate_limited") {
            flashToast("Dictation is busy. Try again in a moment.");
          } else if (code === "upstream_error") {
            flashToast("Dictation failed to start. Try again.");
          }
        });
      return;
    }
    if (isInsideClaudeArtifactHost()) {
      // The artifact frame blocks the browser's microphone, so SpeechRecognition cannot work here
      flashToast("Voice notes are not available on this page. Sign in to Claude, or open the offline file in Chrome or Safari.");
      return;
    }
    if (recognitionRef.current) return;
    const SR =
      typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      flashToast("Voice notes need a browser with speech recognition, such as Chrome or Safari.");
      return;
    }
    try {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        syncCompare(videoRef.current.currentTime, false);
      }
      const rec = new SR();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        const spoken = Array.from(ev.results || [])
          .map((r) => r[0]?.transcript || "")
          .join(" ")
          .trim();
        if (spoken) {
          setNoteText((prev) => (prev ? `${prev.trim()} ${spoken}` : spoken));
          noteInputRef.current?.focus();
        }
      };
      rec.onerror = (ev) => {
        recognitionRef.current = null;
        setIsDictating(false);
        const code = ev && ev.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          flashToast("Microphone blocked. Allow it in this site's browser settings, then try Voice again.");
        } else if (code === "no-speech") {
          flashToast("No speech heard. Try Voice again.");
        } else if (code === "network") {
          flashToast("Voice needs an internet connection in this browser. Type the note instead.");
        } else if (code && code !== "aborted") {
          flashToast("Voice stopped. Try again or type the note.");
        }
      };
      rec.onend = () => {
        recognitionRef.current = null;
        setIsDictating(false);
      };
      recognitionRef.current = rec;
      setIsDictating(true);
      rec.start();
    } catch {
      recognitionRef.current = null;
      setIsDictating(false);
      flashToast("Microphone permission unavailable in this browser frame.");
    }
  }, [flashToast, syncCompare]);

  const markRangeIn = useCallback(() => {
    if (!videoUrl) return;
    const t = Number((videoRef.current?.currentTime ?? currentTime).toFixed(6));
    rangeFromNoteRef.current = false;
    setRangeStartSec(t);
    if (rangeEndSec !== null && rangeEndSec <= t) {
      setRangeEndSec(null);
      setLoopRange(false);
    }
    flashToast(`In point set @ ${formatTime(t)}`);
  }, [videoUrl, currentTime, rangeEndSec, flashToast]);

  const markRangeOut = useCallback(() => {
    if (!videoUrl) return;
    const t = Number((videoRef.current?.currentTime ?? currentTime).toFixed(6));
    rangeFromNoteRef.current = false;
    const start = rangeStartSec !== null ? rangeStartSec : Math.max(0, t - 2);
    if (t < start) {
      setRangeStartSec(t);
      setRangeEndSec(start);
      flashToast(`Range set ${formatTime(t)} -> ${formatTime(start)}`);
    } else {
      setRangeStartSec(start);
      setRangeEndSec(t);
      flashToast(`Range set ${formatTime(start)} -> ${formatTime(t)}`);
    }
  }, [videoUrl, currentTime, rangeStartSec, flashToast]);

  const toggleMute = useCallback(() => {
    if (!videoUrl) return;
    const next = !isMuted;
    setIsMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
    flashToast(next ? "Muted for a visual-only check" : "Audio on");
  }, [videoUrl, isMuted, flashToast]);

  const toggleLoop = useCallback(() => {
    if (!canLoopRange(rangeStartSec, rangeEndSec, timelineFps)) {
      setLoopRange(false);
      flashToast("Mark In and Out before looping that beat");
      return;
    }
    const next = !loopRange;
    setLoopRange(next);
    flashToast(next ? `Looping ${preciseTime(rangeStartSec)} to ${preciseTime(rangeEndSec)}` : "Loop off");
  }, [rangeStartSec, rangeEndSec, loopRange, timelineFps, flashToast]);

  const openNotes = useMemo(() => notes.filter((n) => !n.resolved), [notes]);
  const visibleNotes = useMemo(
    () => filterNotes(hideResolved ? openNotes : notes, query, categoryFilter, preciseTime),
    [hideResolved, openNotes, notes, query, categoryFilter]
  );
  const annotatedOpenCount = useMemo(
    () => openNotes.filter(n => n.annotatedPng).length,
    [openNotes]
  );

  const toggleResolved = useCallback((id) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, resolved: !n.resolved } : n))
    );
  }, []);

  const restoreDeleted = useCallback(() => {
    const undone = undoNoteRef.current;
    if (!undone) return false;
    undoNoteRef.current = null;
    setUndoVisible(false);
    setStatusToast(null);
    setQuery(""); setCategoryFilter(""); setHideResolved(false);
    setNotes((prev) => prev.length >= MAX_IMPORT_NOTES || prev.some(n => n.id === undone.id)
      ? prev : [...prev, undone].sort((a, b) => a.timestampSec - b.timestampSec));
    setActiveNoteId(undone.id);
    return true;
  }, []);

  const jumpToNote = useCallback(
    (note) => {
      if (!note) return;
      if (draftMarks.length) {
        flashToast("Save or clear your drawing before jumping to a note.");
        return;
      }
      if (note.sourceCut && note.sourceCut !== sourceCut) {
        if (compareUrl && note.sourceCut === compareName) {
          setCompareView("single");
          setFlipToV2(true);
        } else if (note.sourceCut === videoName) {
          setCompareView("single");
          setFlipToV2(false);
        } else {
          flashToast(`This note refers to ${note.sourceCut}.`);
        }
      }
      const target = note.marks?.length && Number.isFinite(note.markedAtSec) ? note.markedAtSec : note.timestampSec;
      seekTo(target);
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        syncCompare(target, false);
      }
      setRangeStartSec(note.endTimestampSec ? note.timestampSec : null);
      setRangeEndSec(note.endTimestampSec || null);
      rangeFromNoteRef.current = Boolean(note.endTimestampSec);
      setLoopRange(false);
      setDraftMarks([]);
      setActiveNoteId(note.id);
    },
    [seekTo, syncCompare, draftMarks, flashToast, sourceCut, videoName, compareName, compareUrl]
  );

  const stepNote = useCallback(
    (delta) => {
      const list = visibleNotes;
      if (!list.length) return;
      const curIdx = list.findIndex((n) => n.id === activeNoteId);
      let nextIdx;
      if (curIdx === -1) {
        nextIdx = delta > 0 ? 0 : list.length - 1;
      } else {
        nextIdx = (curIdx + delta + list.length) % list.length;
      }
      const target = list[nextIdx];
      if (target) {
        if (draftMarks.length) return jumpToNote(target);
        jumpToNote(target);
        flashToast(`Note ${nextIdx + 1}/${list.length} @ ${formatTime(target.timestampSec)}`);
      }
    },
    [visibleNotes, activeNoteId, jumpToNote, flashToast, draftMarks]
  );

  useEffect(() => {
    if (!activeNoteId) return;
    const card = document.querySelector('[data-current-note="true"]');
    const list = card?.parentElement;
    if (!list) return;
    const rect = card.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (rect.top < bounds.top) list.scrollTop += rect.top - bounds.top;
    else if (rect.bottom > bounds.bottom) list.scrollTop += Math.min(rect.bottom - bounds.bottom, rect.top - bounds.top);
  }, [activeNoteId]);

  // Keyboard shortcuts when not typing in an input
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (e.key === "Tab") pointerButtonRef.current = null;
      if (e.defaultPrevented || e.isComposing || e.altKey || e.target?.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && (e.shiftKey || e.key.toLowerCase() !== "z")) return;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        if (shortcutsOpen) setShortcutsOpen(false);
        if (lightboxImage) setLightboxImage(null);
        if (exportMenuOpen) setExportMenuOpen(false);
        if (!shortcutsOpen && !lightboxImage && !exportMenuOpen && drawEnabled) setDrawEnabled(false);
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }
      // A button clicked with the mouse keeps focus; Space should still play instead of clicking it again.
      let keyboardButton = false;
      if (tag === "BUTTON" && e.code === "Space") {
        keyboardButton = e.target !== pointerButtonRef.current;
        // Release mouse focus so the key release cannot click the button again.
        if (!keyboardButton) e.target.blur();
      }
      if (shortcutsOpen || lightboxImage || pendingFile || keyboardButton) return;
      if (e.key === "g" || e.key === "G") {
        e.preventDefault();
        jumpRef.current?.focus();
      } else if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "<" || e.key === "{") {
        e.preventDefault();
        stepNote(-1);
      } else if (e.key === ">" || e.key === "}") {
        e.preventDefault();
        stepNote(1);
      } else if (e.key === "," || e.key === "[") {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === "." || e.key === "]") {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key === "j" || e.key === "J") {
        seekTo(currentTime - 5);
      } else if (e.key === "l" || e.key === "L") {
        seekTo(currentTime + 5);
      } else if (e.key === "i" || e.key === "I") {
        e.preventDefault();
        markRangeIn();
      } else if (e.key === "o" || e.key === "O") {
        e.preventDefault();
        markRangeOut();
      } else if (e.key === "r" || e.key === "R") {
        if (activeNoteId && notes.some((n) => n.id === activeNoteId)) {
          e.preventDefault();
          const cur = notes.find((n) => n.id === activeNoteId);
          toggleResolved(activeNoteId);
          flashToast(cur?.resolved ? "Reopened active note" : "Marked active note resolved");
        }
      } else if (e.key === "\\") {
        if (compareUrl && !hasPendingMarks()) {
          e.preventDefault();
          setCompareView("single");
          setFlipToV2((f) => !f);
        }
      } else if ((e.key === "v" || e.key === "V") && !e.repeat && videoRef.current) {
        e.preventDefault();
        startDictation();
      } else if (e.key === "c" || e.key === "C") {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setDrawEnabled(true);
        setActiveTool("circle");
      } else if (e.key === "p" || e.key === "P") {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setDrawEnabled(true);
        setActiveTool("freehand");
      } else if (e.key === "b" || e.key === "B") {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setDrawEnabled(true);
        setActiveTool("box");
      } else if (e.key === "a" || e.key === "A") {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setDrawEnabled(true);
        setActiveTool("arrow");
      } else if (e.key === "m" || e.key === "M") {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setDrawEnabled(true);
        setActiveTool("point");
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        noteInputRef.current?.focus();
      } else if (e.key === "u" || e.key === "U") {
        e.preventDefault();
        toggleMute();
      } else if ((e.key === "k" || e.key === "K") && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleLoop();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (draftMarks.length) {
          e.preventDefault();
          setDraftMarks((m) => m.slice(0, -1));
          return;
        }
        if (undoNoteRef.current && notes.length < MAX_IMPORT_NOTES) {
          e.preventDefault();
          if (restoreDeleted()) flashToast("Restored deleted note");
        }
      }
    };
    const onKeyUp = (e) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "v" || e.key === "V")) {
        stopDictation();
      }
    };
    const onPointerDown = (e) => {
      pointerButtonRef.current = e.target?.closest?.("button") || null;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [
    togglePlay,
    hasPendingMarks,
    stepFrame,
    stepNote,
    seekTo,
    currentTime,
    compareUrl,
    shortcutsOpen,
    lightboxImage,
    exportMenuOpen,
    pendingFile,
    notes.length,
    markRangeIn,
    markRangeOut,
    startDictation,
    stopDictation,
    activeNoteId,
    notes,
    toggleResolved,
    flashToast,
    draftMarks,
    toggleMute,
    toggleLoop,
    drawEnabled,
    restoreDeleted,
  ]);

  const endComparison = () => {
    if (compareUrl) URL.revokeObjectURL(compareUrl);
    replacementRef.current.secondary = null;
    setCompareUrl(null);
    setCompareName("");
    setCompareRatio(null);
    setCompareDuration(0);
    setCompareSize(null);
    setFlipToV2(false);
    setCompareView("single");
    setIsDraggingWipe(false);
    setWipePct(50);
  };

  const handleVideoFile = async (file, isCompare = false, confirmed = false) => {
    if (!file) return;
    if (sample) {
      flashToast("Exit the sample to review your own files.");
      return;
    }
    if (!file.size || !(file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|ogv|mkv)$/i.test(file.name))) {
      flashToast("Choose a playable video file.");
      return;
    }
    if (!isCompare && !confirmed && (notes.length || noteText.trim() || draftMarks.length || (videoUrl && transcriptRaw.trim()))
        && (videoUrl || (videoName && file.name !== videoName))) {
      pauseForNote();
      setPendingFile(file);
      return;
    }
    const url = URL.createObjectURL(file);
    if (isCompare && hasPendingMarks()) {
      URL.revokeObjectURL(url);
      return;
    }
    if (isCompare ? compareUrl : videoUrl) {
      const key = isCompare ? "secondary" : "primary";
      replacementRef.current[key] = url;
      const ready = await canReplaceVideo(url);
      if (replacementRef.current[key] !== url) {
        URL.revokeObjectURL(url);
        return;
      }
      replacementRef.current[key] = null;
      if (!ready) {
        URL.revokeObjectURL(url);
        flashToast("Replacement could not play. Your current cut is still open.");
        return;
      }
    }
    if (isCompare) {
      if (compareUrl) URL.revokeObjectURL(compareUrl);
      setCompareUrl(url);
      setCompareRatio(null);
      setCompareName(file.name);
      setCompareView("wipe");
      setWipePct(50);
      setFlipToV2(false);
    } else {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
        setTranscriptRaw("");
      }
      endComparison();
      setLoopRange(false);
      setVideoUrl(url);
      setVideoName(file.name);
      setVideoMeta({width: 0, height: 0});
      setActiveNoteId(null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setDraftMarks([]);
      setRangeStartSec(null);
      setRangeEndSec(null);
      setWaveformPeaks(null);
      setWaveformNote("");
      const jobId = waveformJobRef.current + 1;
      waveformJobRef.current = jobId;
      if (file.size > MAX_WAVEFORM_FILE_BYTES) {
        setWaveformNote("No waveform for files over 350 MB");
      } else {
        decodeAudioWaveformPeaks(file).then((peaks) => {
          if (waveformJobRef.current !== jobId) return;
          if (peaks) setWaveformPeaks(peaks);
          else setWaveformNote("No waveform: this browser could not read the audio");
        });
      }
    }
  };

  const handleImportJson = async (file) => {
    if (!file || sample) return;
    if (file.size > MAX_IMPORT_BYTES) {
      flashToast("JSON file is too large (25 MB limit).");
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      let shared = null;
      try {
        shared = fromVibeNote(parsed);
      } catch (err) {
        flashToast(err.message);
        return;
      }
      const incoming = shared
        ? shared.notes
        : Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.notes)
            ? parsed.notes
            : [];
      if (!incoming.length) {
        flashToast("No notes found in JSON file.");
        return;
      }
      if (incoming.length + notes.length > MAX_IMPORT_NOTES) {
        flashToast("A review holds 500 notes. Split the file before importing.");
        return;
      }
      const usedIds = new Set(notes.map((n) => n.id));
      const normalized = [];
      for (let i = 0; i < Math.min(incoming.length, MAX_IMPORT_NOTES); i++) {
        const clean = sanitizeImportedNote(incoming[i], i, usedIds);
        if (clean) normalized.push(clean);
      }
      if (normalized.length !== incoming.length) {
        flashToast("Import stopped. Each note needs a valid time and text or a mark.");
        return;
      }
      const fileName = shared ? shared.videoName : typeof parsed?.video?.name === "string" ? parsed.video.name : "";
      const fileGoal = shared ? shared.goal : typeof parsed?.video?.goal === "string" ? parsed.video.goal : "";
      const fileFps = shared ? shared.fps : parsed?.timelineFps;
      const cleanName = fileName.replace(/[\r\n\u0000-\u001f]+/g, " ").trim().slice(0, 255);
      if (!notes.length) {
        if (!videoUrl && cleanName) setVideoName(cleanName);
        if (fileGoal && !projectGoal) setProjectGoal(fileGoal.trim().slice(0, 300));
        if (Math.abs(normalizeTimelineFps(fileFps) - Number(fileFps)) < 0.01) setTimelineFps(normalizeTimelineFps(fileFps));
      }
      setQuery(""); setCategoryFilter(""); setHideResolved(false);
      setNotes((prev) =>
        [...prev, ...normalized].sort((a, b) => a.timestampSec - b.timestampSec)
      );
      const count = `${normalized.length} ${normalized.length === 1 ? "note" : "notes"}`;
      const framesOnDisk = Boolean(shared) && Array.isArray(parsed?.notes)
        && parsed.notes.some((n) => typeof n?.frameImage === "string" && !n.frameImage.startsWith("data:"));
      const framesNote = framesOnDisk ? " Marks are back. Frame pictures saved as separate files stay in their folder." : "";
      flashToast((videoUrl && cleanName && cleanName !== videoName
        ? `Imported ${count}. They were written for ${cleanName.slice(0, 80)}, not the open video.`
        : `Imported ${count}.`) + framesNote);
    } catch {
      flashToast("Could not parse JSON file.");
    }
  };

  const updateWipeFromPointer = (clientX) => {
    const el = wipeStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(2, Math.min(98, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    setWipePct(pct);
  };

  const applyRangeEdge = (edge, targetSec) => {
    if (!duration || rangeStartSec === null || rangeEndSec === null) return;
    const next = adjustRangeEdge(edge, targetSec, rangeStartSec, rangeEndSec, duration, 1 / timelineFps);
    rangeFromNoteRef.current = false;
    setRangeStartSec(next.start);
    setRangeEndSec(next.end);
    setStatusToast((curr) => (curr && !curr.action ? null : curr));
    const edgeTime = edge === "start" ? next.start : next.end;
    if (!draftMarks.length) {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        syncCompare(edgeTime, false);
      }
      seekTo(edgeTime);
    }
  };

  const updateRangeEdgeFromPointer = (edge, clientX) => {
    const el = scrubberRef.current;
    if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    applyRangeEdge(edge, ratio * duration);
  };

  // A deterministic, offline cut. No recording permission or startup render.
  const loadDemoSession = () => {
    if (!empty) return;
    setSample(true);
    setVideoName("Field Notes.mp4");
    setVideoUrl(fieldNotes);
    setProjectGoal(SAMPLE_GOAL);
    const marks = [{id: "birds", kind: "circle", color: "#72DFA5",
      points: [{x: .25, y: .06}, {x: .47, y: .31}]}];
    setActiveNoteId("birds");
    setNotes([
      {id: "birds", timestampSec: 1.2, category: "motion", marks, resolved: false,
       text: "Hold on the birds for half a second longer before the title changes."},
      {id: "title", timestampSec: 4.5, category: "caption", resolved: false,
       marks: [{id: "title-box", kind: "box", color: "#FBBF24", points: [{x: .04, y: .65}, {x: .56, y: .83}]}],
       text: "Move the title up so the player controls never cover it."},
    ]);
  };

  useEffect(() => {
    if (!sample) return;
    let cancelled = false;
    const preview = document.createElement("video");
    preview.muted = true;
    preview.src = fieldNotes;
    const frames = [{id: "birds", time: 1.2}, {id: "title", time: 4.5}];
    let index = 0;
    preview.onloadedmetadata = () => { preview.currentTime = frames[0].time; };
    preview.onseeked = () => {
      if (cancelled || !frames[index]) return;
      const {id} = frames[index++];
      const canvas = document.createElement("canvas");
      canvas.width = preview.videoWidth;
      canvas.height = preview.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(preview, 0, 0);
      const note = notes.find(n => n.id === id);
      if (note) {
        note.marks.forEach(mark => drawMarkOnContext(ctx, mark, canvas.width, canvas.height));
        const annotatedPng = encodeFrame(canvas);
        setNotes(list => list.map(n => n.id === id ? {...n, annotatedPng} : n));
      }
      if (frames[index]) preview.currentTime = frames[index].time;
    };
    // Decode the embedded bytes directly. Some hosts block fetch on data: URLs.
    Promise.resolve()
      .then(() => decodeAudioWaveformPeaks(new Blob([dataUrlToBytes(fieldNotes)], {type: "video/mp4"})))
      .then(peaks => { if (!cancelled) setWaveformPeaks(peaks); })
      .catch(() => {});
    return () => { cancelled = true; preview.onseeked = null; preview.onloadedmetadata = null; preview.removeAttribute("src"); };
  }, [sample]);

  // Capture the current paused frame and its marks as a JPEG data URL
  const captureAnnotatedFrame = useCallback(() => {
    const useCompare =
      compareView === "single" && flipToV2 && compareUrl && compareVideoRef.current?.videoWidth;
    const v = useCompare ? compareVideoRef.current : videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight || v.seeking || v.readyState < 2) return null;
    try {
      const off = document.createElement("canvas");
      const maxW = 1280;
      const scale = Math.min(1, maxW / Math.max(v.videoWidth, v.videoHeight));
      off.width = Math.round(v.videoWidth * scale);
      off.height = Math.round(v.videoHeight * scale);
      const ctx = off.getContext("2d");
      ctx.drawImage(v, 0, 0, off.width, off.height);
      for (const mark of draftMarks) {
        drawMarkOnContext(ctx, mark, off.width, off.height);
      }
      // Timecode of the frame actually drawn on, sized to the frame so it stays readable on vertical video
      const stamp = preciseTime(videoRef.current?.currentTime ?? currentTime);
      const size = Math.max(14, Math.round(Math.min(off.width, off.height) / 34));
      ctx.font = `600 ${size}px ui-monospace, SFMono-Regular, monospace`;
      const boxW = Math.ceil(ctx.measureText(stamp).width) + size * 1.4;
      ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
      ctx.fillRect(size, size, boxW, size * 2.1);
      ctx.fillStyle = "#72DFA5";
      ctx.fillText(stamp, size * 1.7, size * 2.45);
      return encodeFrame(off);
    } catch {
      return null;
    }
  }, [draftMarks, currentTime, compareView, flipToV2, compareUrl]);

  const getNormalizedPoint = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handleCanvasPointerDown = (e) => {
    if (!drawEnabled || !videoUrl) return;
    if (currentView === "v2" && compareVideoRef.current && currentTime >= compareVideoRef.current.duration) {
      return flashToast("The second cut has ended. Go back to a frame in v2.");
    }
    if (draftMarks.length >= 50) return flashToast("Save this note before adding more marks.");
    if (compareView === "wipe" || compareView === "side") {
      setCompareView("single");
      setFlipToV2(false);
      return flashToast("Choose v1 or v2, then mark that frame.");
    }
    e.preventDefault();
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      syncCompare(videoRef.current.currentTime, false);
    }
    const pt = getNormalizedPoint(e);
    const id = `mark-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newMark = {
      id,
      kind: activeTool,
      color: activeColor,
      points: activeTool === "point" ? [pt] : [pt, pt],
    };
    setDraftMarks((prev) => [...prev, newMark]);
    if (activeTool !== "point") {
      setIsDrawing(true);
    }
  };

  const handleCanvasPointerMove = (e) => {
    if (!isDrawing || !drawEnabled) return;
    const pt = getNormalizedPoint(e);
    setDraftMarks((prev) => {
      if (!prev.length) return prev;
      const copy = [...prev];
      const last = { ...copy[copy.length - 1] };
      if (last.kind === "freehand") {
        // Keep endpoints and simplify long strokes to stay inside the JSON import limit.
        const points = last.points.length < 500 ? last.points : last.points.filter((_, i) => i % 2 === 0);
        last.points = [...points, pt];
      } else {
        last.points = [last.points[0], pt];
      }
      copy[copy.length - 1] = last;
      return copy;
    });
  };

  const handleCanvasPointerUp = () => {
    if (isDrawing) setIsDrawing(false);
  };

  const currentQuote = useMemo(
    () => findQuoteAtTime(transcriptEntries, rangeStartSec ?? currentTime),
    [transcriptEntries, rangeStartSec, currentTime]
  );

  const addNote = () => {
    if (notes.length >= MAX_IMPORT_NOTES) return flashToast("500 notes reached. Export the session before starting another.");
    const trimmed = noteText.trim();
    if (!trimmed && draftMarks.length === 0) return;
    if (currentView === "v2" && compareVideoRef.current && currentTime >= compareVideoRef.current.duration) {
      return flashToast("The second cut has ended. Go back to a frame in v2.");
    }
    if (trimmed.length > 2000) return flashToast("Split this note into parts of 2,000 characters or less.");
    const png = draftMarks.length > 0 ? captureAnnotatedFrame() : null;
    if (draftMarks.length && !png) return flashToast("Frame unavailable. Let the video load, then add this note again.");
    const bike =
      bikeOpen && editorMode === "ai" && (bikeFailed.trim() || bikeWhy.trim() || bikeRule.trim())
        ? {
            whatFailed: bikeFailed.trim() || trimmed,
            whyItHurts: bikeWhy.trim() || "Breaks viewer attention or polish.",
            invariantRule: bikeRule.trim() || trimmed,
          }
        : null;

    const playhead = videoRef.current?.currentTime ?? currentTime;
    // A range picked up by opening an older note no longer applies once the playhead leaves it.
    const staleRange = rangeFromNoteRef.current && rangeStartSec !== null
      && (playhead < rangeStartSec - 0.001 || playhead > (rangeEndSec ?? rangeStartSec) + 0.001);
    const rangeStart = staleRange ? null : rangeStartSec;
    const rangeEnd = staleRange ? null : rangeEndSec;
    const startTs =
      Number((rangeStart ?? playhead).toFixed(6));
    // Marks belong to the frame they were drawn on, which can differ from the range start.
    const drawnAt = Number(playhead.toFixed(6));
    const entry = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampSec: startTs,
      ...(png && Math.abs(drawnAt - startTs) > 0.0005 ? {markedAtSec: drawnAt} : {}),
      sourceCut,
      endTimestampSec:
        rangeEnd !== null && rangeEnd > startTs
          ? Number(rangeEnd.toFixed(6))
          : null,
      spokenQuote: findQuoteAtTime(transcriptEntries, startTs) || undefined,
      category: noteCategory,
      text: trimmed || "See the marked area on the frame.",
      marks: draftMarks,
      annotatedPng: png,
      bikeMethod: bike,
      promotedToRule: Boolean(bike && bike.invariantRule),
      resolved: false,
      createdAt: new Date().toISOString(),
    };

    setQuery(""); setCategoryFilter("");
    setNotes((prev) => [...prev, entry].sort((a, b) => a.timestampSec - b.timestampSec));
    setActiveNoteId(entry.id);
    noteInputRef.current?.blur();
    setNoteText("");
    setDraftMarks([]);
    setRangeStartSec(null);
    setRangeEndSec(null);
    setLoopRange(false);
    setBikeFailed("");
    setBikeWhy("");
    setBikeRule("");
    setBikeOpen(false);
    setDrawEnabled(false);
  };

  const removeNote = (id) => {
    undoNoteRef.current = notes.find(n => n.id === id);
    setUndoVisible(true);
    setNotes(prev => prev.filter(n => n.id !== id));
    setActiveNoteId((cur) => (cur === id ? null : cur));
    setEditingNoteId((cur) => (cur === id ? null : cur));
    flashToast("Note removed.", {label: "Undo", run: restoreDeleted});
  };

  const beginNoteEdit = (note) => {
    cancelEditRef.current = false;
    setEditingNoteId(note.id);
    setEditingDraft(note.text || "");
  };

  const commitNoteEdit = (note) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    const trimmed = editingDraft.trim();
    const hasMarks = Array.isArray(note.marks) && note.marks.length > 0;
    if (!trimmed && !hasMarks) {
      flashToast("Write a note or keep a screen mark");
      setEditingNoteId(null);
      return;
    }
    const nextText = trimmed || "See the marked area on the frame.";
    setNotes((prev) =>
      prev.map((item) => (item.id === note.id && item.text !== nextText ? { ...item, text: nextText } : item))
    );
    setEditingNoteId(null);
  };

  const cancelNoteEdit = () => {
    cancelEditRef.current = true;
    setEditingNoteId(null);
  };

  const askClearRecovery = () => {
    clearCandidate.current = displayedRecovery.current;
    clearDialog.current?.showModal();
  };

  const clearRecovery = () => {
    clearDialog.current?.close();
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!clearCandidate.current || raw !== clearCandidate.current) {
        flashToast("Saved review changed. Nothing cleared. Export current work before reloading.");
        return;
      }
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      savedHere.current = displayedRecovery.current = clearCandidate.current = null;
      setRemember(false);
      setSavedSessionCount(0);
      setSaveHint("");
      setRecoveryConflict(null);
      flashToast("Browser copy cleared. Recovery is off for this tab.");
    } catch {
      flashToast("Could not clear this browser’s saved review.");
    }
  };

  const restoreSavedSession = () => {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw || raw.length > SESSION_JSON_LIMIT + 500000) {
        flashToast("No saved review to restore");
        return;
      }
      const parsed = JSON.parse(raw);
      const incoming = Array.isArray(parsed?.notes) ? parsed.notes : [];
      const usedIds = new Set();
      const normalized = [];
      for (let i = 0; i < Math.min(incoming.length, MAX_IMPORT_NOTES); i++) {
        const clean = sanitizeImportedNote(incoming[i], i, usedIds);
        if (clean) normalized.push(clean);
      }
      if (!normalized.length || normalized.length !== incoming.length) {
        flashToast("Saved review could not be restored safely");
        return;
      }
      normalized.sort((a, b) => a.timestampSec - b.timestampSec);
      savedHere.current = displayedRecovery.current = raw;
      setNotes(normalized);
      if (typeof parsed.videoName === "string") setVideoName(parsed.videoName.slice(0,255));
      if (typeof parsed.projectGoal === "string") {
        setProjectGoal(parsed.projectGoal.slice(0, 300));
      }
      if (TIMELINE_FPS_OPTIONS.includes(Number(parsed.timelineFps))) {
        setTimelineFps(Number(parsed.timelineFps));
      }
      flashToast(
        `Restored ${normalized.length} ${normalized.length === 1 ? "note" : "notes"}. Open the same video to line them up.`
      );
    } catch {
      flashToast("Could not restore the saved review");
    }
  };

  const takeDroppedVideos = (dataTransfer) =>
    Array.from(dataTransfer?.files || []).filter((file) => {
      const type = file.type || "";
      if (type.startsWith("video/")) return true;
      return /\.(mp4|mov|m4v|webm|ogv|mkv)$/i.test(file.name || "");
    });

  const onPageDragEnter = (e) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setFileDrag(true);
  };

  const onPageDragOver = (e) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onPageDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setFileDrag(false);
  };

  const onPageDrop = (e) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setFileDrag(false);
    if (sample) return flashToast("Exit the sample to review your own files.");
    const files = takeDroppedVideos(e.dataTransfer);
    if (!files.length) {
      flashToast("Drop a video file (mp4, mov, or webm)");
      return;
    }
    if (!videoUrl) {
      if (notes.length && videoName && videoName !== files[0].name) {
        setPendingFile(files[0]);
        return;
      }
      handleVideoFile(files[0], false);
      if (files[1]) handleVideoFile(files[1], true);
      flashToast(files[1] ? "Opened v1 and v2" : `Opened ${files[0].name}`);
      return;
    }
    handleVideoFile(files[0], true);
    flashToast(`Comparing v2: ${files[0].name}`);
  };

  const togglePromoteRule = (id) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, promotedToRule: !n.promotedToRule } : n))
    );
  };

  // Resolve Claude downloads capability early so clicks save immediately
  useEffect(() => {
    getClaudeDownloads();
  }, []);

  const numbers = useMemo(() => noteNumbers(notes), [notes]);
  const baseName = safeFileStem(videoName);

  const downloadPng = async (dataUrl, filename) => {
    if (!dataUrl) return;
    const bytes = dataUrlToBytes(dataUrl);
    const mime = /^data:([^;,]+)/.exec(dataUrl)?.[1] || "image/jpeg";
    const outcome = await saveViaClaudeOrAnchor(filename, bytes, () => ({ href: dataUrl }));
    if (outcome === "saved" || outcome === "anchor") {
      flashToast(`Saved ${filename}`);
      return;
    }
    // The viewer cancelled the save dialog, or one is already open: respect that, no fallback
    if (outcome === "declined" || outcome === "rate_limited") return;
    // This viewer blocks downloads. Copy the image when the clipboard takes it, otherwise show it to copy by hand.
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        // Browsers only take PNG on the clipboard, so convert JPEG and WebP frames first.
        const blob = mime === "image/png" ? new Blob([bytes], { type: mime }) : await toPngBlob(dataUrl);
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        flashToast("This page cannot save files. The frame is copied, so paste it next to your notes.");
        return;
      }
    } catch {
      // Fallback to interactive lightbox preview below
    }
    setLightboxImage({ dataUrl, filename });
  };

  const saveText = async (filename, text, type) =>
    saveViaClaudeOrAnchor(filename, text, () => {
      const blob = new Blob([text], { type });
      const url = URL.createObjectURL(blob);
      return { href: url, revoke: () => URL.revokeObjectURL(url) };
    });

  const vibeNoteDoc = (frames) =>
    toVibeNote({
      notes,
      videoName: videoName || "untitled-video",
      label: compareUrl ? "v1" : undefined,
      duration,
      width: videoMeta.width,
      height: videoMeta.height,
      fps: timelineFps,
      goal: projectGoal,
      frames,
      compare: compareUrl && compareName
        ? {name: compareName, label: "v2", duration: compareDuration, width: compareSize?.width, height: compareSize?.height}
        : null,
    });

  // Notes for AI: the shared vibe-note format. With frames, each marked frame rides inside the file.
  const downloadJsonExport = async (includeFrames = false) => {
    setExportMenuOpen(false);
    const json = JSON.stringify(vibeNoteDoc(includeFrames ? "inline" : "none"), null, 2);
    if (new Blob([json]).size > MAX_IMPORT_BYTES) {
      flashToast("Over 25 MB. Export Notes for AI and All frames (.zip) instead.");
      return;
    }
    const filename = `${baseName}${includeFrames ? "-with-frames" : ""}.vibe-note.json`;
    const outcome = await saveText(filename, json, "application/json");
    if (outcome === "saved" || outcome === "anchor") {
      flashToast(`Saved ${filename}`);
      return;
    }
    // The viewer cancelled the save dialog, or one is already open: respect that, no fallback
    if (outcome === "declined" || outcome === "rate_limited") return;
    if (includeFrames) {
      flashToast("This page cannot save files. Use Notes for AI (.json), which copies instead, or open the offline file.");
      return;
    }
    if (await copyText(json, "json")) flashToast("This page cannot save files, so the notes JSON is copied. Paste it into a .json file or your AI.");
  };

  // All frames: one zip with the notes file and every marked frame as its own image.
  const downloadFramesZip = async () => {
    setExportMenuOpen(false);
    const withFrames = notes.filter(n => n.annotatedPng);
    if (!withFrames.length) return;
    const doc = vibeNoteDoc("files");
    const files = [{ name: `${baseName}.vibe-note.json`, data: JSON.stringify(doc, null, 2) }];
    for (const n of withFrames) {
      files.push({
        name: `frames/${frameFileName(numbers.get(n.id), n.markedAtSec ?? n.timestampSec, n.annotatedPng)}`,
        data: dataUrlToBytes(n.annotatedPng),
      });
    }
    const zip = buildZip(files);
    const filename = `${baseName}-frames.zip`;
    const outcome = await saveViaClaudeOrAnchor(filename, zip, () => {
      const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
      return { href: url, revoke: () => URL.revokeObjectURL(url) };
    });
    if (outcome === "saved" || outcome === "anchor") {
      flashToast(`Saved ${filename} (${withFrames.length} ${withFrames.length === 1 ? "frame" : "frames"})`);
      return;
    }
    if (outcome === "declined" || outcome === "rate_limited") return;
    flashToast("This page cannot save files. Download frames one at a time from each note, or open the offline file.");
  };

  const downloadEdlExport = async () => {
    setExportMenuOpen(false);
    const targetNotes = openNotes;
    if (!targetNotes.length) return;
    const edl = buildResolveEdl(targetNotes, baseName, timelineFps, videoName);
    const filename = `${baseName}-resolve-markers.edl`;
    const outcome = await saveText(filename, edl, "text/plain;charset=utf-8");
    if (outcome === "saved" || outcome === "anchor") {
      flashToast(`Saved ${filename} (Resolve: Import Timeline Markers from EDL)`);
      return;
    }
    if (outcome === "declined" || outcome === "rate_limited") return;
    if (await copyText(edl, "edl")) flashToast("This page cannot save files, so the EDL markers are copied.");
  };

  const downloadCsvExport = async () => {
    setExportMenuOpen(false);
    const targetNotes = openNotes;
    if (!targetNotes.length) return;
    const csv = buildMarkersCsv(targetNotes, timelineFps, numbers);
    const filename = `${baseName}-markers.csv`;
    const outcome = await saveText(filename, csv, "text/csv;charset=utf-8");
    if (outcome === "saved" || outcome === "anchor") {
      flashToast(`Saved ${filename}`);
      return;
    }
    if (outcome === "declined" || outcome === "rate_limited") return;
    if (await copyText(csv, "csv")) flashToast("This page cannot save files, so the CSV markers are copied.");
  };

  const downloadContactSheetExport = async () => {
    setExportMenuOpen(false);
    const sheetUrl = await buildContactSheetPng(openNotes, videoName || "Current cut", numbers);
    if (!sheetUrl) {
      flashToast("Draw on at least one frame to export a contact sheet.");
      return;
    }
    await downloadPng(sheetUrl, `${baseName}-contact-sheet.${imageExtension(sheetUrl)}`);
  };

  const masterFeedbackPrompt = useMemo(() => buildBrief({
    mode: editorMode,
    notes,
    videoName,
    width: videoUrl ? videoMeta.width : 0,
    height: videoUrl ? videoMeta.height : 0,
    duration: videoUrl ? duration : 0,
    fps: timelineFps,
    goal: projectGoal,
    today: new Date().toISOString().slice(0, 10),
  }), [notes, videoUrl, videoName, videoMeta, duration, projectGoal, editorMode, timelineFps]);

  const learningPassPrompt = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const rules = notes.filter((n) => n.promotedToRule);
    const lines = [
      `# Learning Pass: Update Editing Skill & Rules (${today})`,
      "",
      "Update our editing `rules.md` / `SKILL.md` using the Bike Method (what failed, why it hurt the viewer, and the permanent rule so the same mistake never repeats):",
      "",
    ];
    if (!rules.length) {
      lines.push("- Mark any note with the shield icon (Promote to Rule) to include it in this learning pass.");
    } else {
      rules.forEach((r, i) => {
        lines.push(`${i + 1}. **Rule:** ${r.bikeMethod?.invariantRule || r.text}`);
        if (r.bikeMethod?.whatFailed) lines.push(`   - Observed failure: ${r.bikeMethod.whatFailed}`);
        if (r.bikeMethod?.whyItHurts) lines.push(`   - Viewer impact: ${r.bikeMethod.whyItHurts}`);
        lines.push(`   - Triggered at: ${formatTime(r.timestampSec)} (${r.category})`);
      });
    }
    lines.push(
      "",
      "Propose rules for review. Flag conflicts with existing guidance and wait for approval before changing shared instructions.",
      "Keep each rule concise, testable, scoped to the right format/style, and free of vague taste adjectives."
    );
    return lines.join("\n");
  }, [notes]);

  const copyText = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch {} finally { ta.remove(); }
      if (!ok) {
        flashToast("Copy blocked. Select the text in Preview or open the offline file.");
        return false;
      }
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    return true;
  };

  // Surface tokens aligned with the Vibe Feedback palette
  const t = dark
    ? {
        page: "bg-[#000000] text-[#F2F0EF]",
        surface: "bg-[#111312] border-[#252525]",
        surfaceAlt: "bg-[#181B1A] border-[#2A2D2B]",
        muted: "text-[#9CA8A1]",
        chip: "bg-[#1C211F] text-[#D7E3DC] border-[#2C3531] hover:border-[#3F7F5E]",
        input: "bg-[#0B0D0C] border-[#2A2D2B] text-[#F2F0EF] placeholder-[#99A59F] focus:border-[#72DFA5]",
        accentBtn: "bg-[#0F583D] hover:bg-[#176E4E] text-[#F2F0EF] border-[#3F7F5E]",
        segOn: "bg-[#1D2E26] text-[#72DFA5] border-[#3F7F5E]",
        mintText: "text-[#72DFA5]",
        timeBadge: "bg-[#0F583D]/25 text-[#72DFA5] border-[#3F7F5E]/40",
        markCount: "text-[#81B58C]",
        swatchIdle: "border-white/30 opacity-75",
      }
    : {
        page: "bg-[#F2F0EF] text-[#141715]",
        surface: "bg-[#FFFFFF] border-[#DDD9D5]",
        surfaceAlt: "bg-[#F7F6F5] border-[#E3DFDB]",
        muted: "text-[#58635D]",
        chip: "bg-[#F2F0EF] text-[#1F2723] border-[#D7D2CE] hover:border-[#0F583D]",
        input: "bg-[#FFFFFF] border-[#D4CFCB] text-[#141715] placeholder-[#646F69] focus:border-[#0F583D]",
        accentBtn: "bg-[#0F583D] hover:bg-[#0B4530] text-[#FFFFFF] border-[#0F583D]",
        segOn: "bg-[#E1ECE6] text-[#0F583D] border-[#0F583D]/40",
        mintText: "text-[#0F583D]",
        timeBadge: "bg-[#0F583D]/12 text-[#0F583D] border-[#0F583D]/25",
        markCount: "text-[#3F7F5E]",
        swatchIdle: "border-[#B8B2AD] opacity-90",
      };

  const sideBySide = Boolean(compareUrl && compareView === "side");
  const ratio = currentView === "v2" && compareRatio ? compareRatio : (videoMeta.width || 16) / (videoMeta.height || 9);
  // Vertical video gets more height so small captions and buttons are easy to circle.
  const portrait = ratio < 1;
  const stageWidth = `min(${sideBySide ? "calc(50% - 1px)" : "100%"}, ${(portrait ? 600 : 430) * ratio}px, ${(portrait ? 58 : 47) * ratio}svh)`;
  const viewDuration = currentView === "v2" && compareDuration ? compareDuration : duration;
  const viewTime = Math.min(currentTime, viewDuration || currentTime);
  const aiMode = editorMode === "ai";
  const promptTab = aiMode ? activePromptTab : "feedback";
  const showRange = rangeOpen || rangeStartSec !== null || rangeEndSec !== null;
  const activeToolLabel = DRAW_TOOLS.find(tool => tool.id === activeTool)?.label || "Draw";
  const activePromptText =
    promptTab === "feedback" ? masterFeedbackPrompt : learningPassPrompt;

  return (
    <div
      className={`min-h-screen ${t.page} font-sans antialiased transition-colors duration-200`}
      onDragEnter={onPageDragEnter}
      onDragOver={onPageDragOver}
      onDragLeave={onPageDragLeave}
      onDrop={onPageDrop}
    >
      <dialog ref={swapDialog} aria-labelledby="swap-heading" onClose={() => setPendingFile(null)}
        className={`m-auto w-[min(92vw,400px)] p-6 border rounded-2xl backdrop:bg-black/70 ${t.surface} ${dark ? "text-white" : "text-black"}`}>
        {pendingFile && <>
        <h2 className="font-semibold text-lg" id="swap-heading">Replace the current video?</h2>
        <p className={`text-sm mt-2 mb-5 ${t.muted}`}>Your notes keep their timecodes. The comparison, current marks and range will reset. Paste any transcript again for this cut.</p>
        <div className="flex justify-end gap-2 text-sm">
          <button autoFocus onClick={() => swapDialog.current.close()} className={`rounded-lg px-3 py-2 border ${t.chip}`}>Cancel</button>
          <button onClick={() => {handleVideoFile(pendingFile, false, true); swapDialog.current.close();}} className={`rounded-lg px-3 py-2 border ${t.accentBtn}`}>Keep notes and replace</button>
        </div>
        </>}
      </dialog>

      {/* Top Bar */}
      <header className={`sticky top-0 z-30 border-b ${t.surface} backdrop-blur-md bg-opacity-95`}>
        <div className="max-w-7xl mx-auto px-4 min-h-14 py-2 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <a href="https://github.com/paytonbilodeau/vibe-feedback" target="_blank" rel="noopener noreferrer"
              aria-label="Vibe Feedback guide" className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-base">
              <VibeMark dark={dark} />
              <span className={videoUrl ? "hidden sm:inline" : ""}>Vibe Feedback</span>
            </a>
            <div className="hidden md:flex items-baseline gap-2 truncate">
              {videoUrl && <span className={`text-xs truncate max-w-64 ${t.muted}`}>{sample ? "Sample review" : videoName}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sample && <button onClick={exitSample} className={`text-xs px-3 py-2 rounded-lg border ${t.chip}`}>Exit sample</button>}
            {videoUrl && !sample && (
              <label
                className={`cursor-pointer focus-within:ring-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition active:scale-[0.97] ${t.chip}`}
                title="Load a second version (v2) to compare side by side"
              >
                <Columns className="w-3.5 h-3.5" />
                <span>{compareUrl ? "Swap v2" : "Compare"}</span>
                <input
                  type="file"
                  accept="video/*"
                  aria-label="Compare with another video"
                  className="sr-only"
                  onChange={(e) => {
                    handleVideoFile(e.target.files?.[0], true);
                    e.target.value = "";
                  }}
                />
              </label>
            )}

            {compareUrl && (
              <div
                className={`inline-flex items-center rounded-lg border overflow-hidden ${
                  dark ? "border-[#2C3531]" : "border-[#D7D2CE]"
                }`}
              >
                {[
                  ["v1", "v1", videoName],
                  ["v2", "v2", `${compareName} · v1 audio`],
                  ["wipe", "Wipe", "Drag to compare"],
                  ["side", "Side", "Side by side"],
                ].map(([mode, label, title]) => (
                  <button
                    key={mode}
                    title={title}
                    aria-pressed={currentView === mode}
                    onClick={() => {
                      if (hasPendingMarks()) return;
                      setCompareView(mode === "v1" || mode === "v2" ? "single" : mode);
                      setFlipToV2(mode === "v2");
                    }}
                    className={`px-2.5 py-1.5 text-xs font-medium transition ${currentView === mode ? t.accentBtn : t.chip}`}
                  >
                    {label}
                  </button>
                ))}
                <button aria-label="End comparison" title="End comparison" onClick={() => {if (!hasPendingMarks()) endComparison();}}
                  className={`p-2 ${t.chip}`}><X className="w-3 h-3" /></button>
              </div>
            )}

            {videoUrl && <button
              onClick={() => setTranscriptOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition active:scale-[0.97] ${
                transcriptEntries.length > 0 ? t.accentBtn : t.chip
              }`}
              aria-label={transcriptEntries.length ? `SRT (${transcriptEntries.length})` : "Add SRT"}
              aria-expanded={transcriptOpen}
              title="Paste SRT or transcript to auto-quote the exact spoken line at each timestamp"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {transcriptEntries.length > 0 ? `SRT (${transcriptEntries.length})` : "Add SRT"}
              </span>
              {transcriptEntries.length > 0 && <span className="sm:hidden font-mono">{transcriptEntries.length}</span>}
            </button>}

            {!empty && <button
              onClick={() => setShortcutsOpen(true)}
              className={`p-2 rounded-lg border transition active:scale-[0.97] ${t.chip}`}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="w-4 h-4" />
            </button>}

            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg border transition active:scale-[0.97] ${t.chip}`}
              aria-label="Toggle light and dark theme"
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {inClaude && bannerOpen && (
        <div className={`border-b ${t.surfaceAlt}`}>
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-start gap-3 text-xs">
            <div className="flex-1 min-w-0">
              <p>
                <span className="font-semibold">What works on this page:</span> review, draw on frames, copy notes and export files.
                Your video and notes stay in this browser. To have your AI read the notes and make the edits, set up the repo.
              </p>
              <WantMore t={t} copyText={copyText} copiedId={copiedId} />
            </div>
            <button aria-label="Hide this message" onClick={() => setBannerOpen(false)} className={`p-1 rounded hover:opacity-80 ${t.muted}`}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {/* Optional SRT / Transcript Drawer */}
      {transcriptOpen && (
        <div className={`border-b ${t.surfaceAlt}`}>
          <div className="max-w-7xl mx-auto px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                <FileText className={`w-3.5 h-3.5 ${t.mintText}`} />
                <span>Optional SRT / WebVTT / Timestamped Transcript (auto-quotes the spoken line when you pause)</span>
              </div>
              <button
                aria-label="Close transcript"
                onClick={() => setTranscriptOpen(false)}
                className={`p-1 rounded hover:opacity-80 ${t.muted}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              aria-label="Transcript"
              value={transcriptRaw}
              onChange={(e) => setTranscriptRaw(e.target.value)}
              rows={4}
              placeholder="Paste .srt, .vtt subtitles, or [00:12] timestamped lines here..."
              className={`w-full rounded-lg border px-3 py-2 text-xs font-mono outline-none ${t.input}`}
            />
          </div>
        </div>
      )}

                <input
                  ref={importJsonRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    handleImportJson(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
      {/* Main 2-Column Workspace */}
      <main className={empty ? "mx-auto max-w-3xl px-4 py-8 sm:py-[10vh]" : "max-w-7xl mx-auto px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4"}>
        {/* LEFT: Video Stage + Markup + Note Composer */}
        <section className="lg:col-span-7 min-w-0 flex flex-col gap-3">
          {/* Video Drop / Player Card */}
          <div className={`rounded-2xl border overflow-hidden ${t.surface} ${fileDrag ? "ring-2 ring-[#72DFA5]" : ""}`}>
            {!videoUrl ? (
              <div className="px-5 py-12 sm:py-16 flex flex-col items-center justify-center text-center">
                {empty && <svg aria-hidden="true" viewBox="0 0 200 86" width="190" className={`mb-6 ${t.mintText}`}>
                  <rect x="21" y="5" width="158" height="70" rx="10" fill="currentColor" opacity=".06"/>
                  <rect x="21" y="5" width="158" height="70" rx="10" fill="none" stroke="currentColor" opacity=".3"/>
                  {Array.from({length: 39}, (_,i) => {
                    const size = 3+Math.abs(Math.sin(i*1.7)*Math.cos(i*.31))*29;
                    return <rect key={i} x={33+i*3.5} y={41-size/2} width="1.8" height={size} rx=".9" fill="currentColor" opacity={i<23 ? .9 : .3}/>;
                  })}
                  <path d="M113 14V67" stroke="currentColor" strokeWidth="1.5"/><path d="M108 12H118L113 19Z" fill="currentColor"/>
                  <path d="M135 23C102 6 84 26 87 46C92 75 151 66 143 31C139 18 123 16 112 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
                </svg>}
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mb-3">{empty ? "Show exactly what to change" : sample ? "The sample stopped playing" : "Reconnect your video"}</h1>
                <p className={`text-sm sm:text-base leading-relaxed max-w-md mb-7 ${t.muted}`}>
                  {empty ? "Drop a video here. Pause, circle a detail and send one timed list of fixes to your editor."
                    : sample ? "Reload it, or choose Exit sample to open your own video."
                    : (videoName || "Choose the cut these notes belong to.")}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {sample ? (
                    <button onClick={() => setVideoUrl(fieldNotes)} className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium border ${t.accentBtn}`}>
                      <Play className="w-4 h-4" />Reload sample
                    </button>
                  ) : (
                  <label className={`relative overflow-hidden cursor-pointer inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium focus-within:ring-2 ${t.accentBtn}`}>
                    <Upload className="w-4 h-4" />
                    <span>Open video</span>
                    <input type="file" accept="video/*" aria-label="Open video" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      onChange={(e) => {handleVideoFile(e.target.files?.[0], false); e.target.value = "";}} />
                  </label>
                  )}
                  {empty && undoVisible && <button onClick={restoreDeleted} className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium border ${t.chip}`}>
                    <Undo2 className="w-4 h-4" />Undo deletion
                  </button>}
                  {empty && <button onClick={loadDemoSession} className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium border ${t.chip}`}>
                    <Play className="w-4 h-4" />Try sample
                  </button>}
                  {savedSessionCount > 0 && notes.length === 0 && (
                    <button
                      type="button"
                      onClick={restoreSavedSession}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition active:scale-[0.97] ${t.chip}`}
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>Restore last review ({savedSessionCount})</span>
                    </button>
                  )}
                </div>
                {empty && <div className={`mt-6 text-xs flex flex-wrap gap-3 items-center justify-center ${t.muted}`}>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" className={dark ? "accent-[#72DFA5]" : "accent-[#0F583D]"} checked={remember} onChange={e => setRemember(e.target.checked)} />
                    Save notes and marked frames in this browser
                  </label>
                  {savedSessionCount > 0 && <button className="underline" onClick={askClearRecovery}>Clear saved review</button>}
                </div>}
                {empty && <div className={`mt-3 text-xs ${t.muted}`}>
                  Video stays on this device <span aria-hidden="true"> · </span>
                  <button onClick={() => importJsonRef.current?.click()} className="underline underline-offset-4">Import notes</button>
                </div>}
              </div>
            ) : (
              <div>
                {/* Video + Canvas Stage */}
                <div
                  onPointerMove={(e) => {
                    if (isDraggingWipe) updateWipeFromPointer(e.clientX);
                  }}
                  onPointerUp={() => setIsDraggingWipe(false)}
                  onPointerCancel={() => setIsDraggingWipe(false)}
                  className="relative bg-black select-none flex items-center justify-center gap-0.5"
                >
                  <div
                    ref={wipeStageRef}
                    style={{width: stageWidth, aspectRatio: ratio}}
                    className="relative"
                  >
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      className="w-full h-full object-contain bg-black block"
                      playsInline
                      onClick={() => {
                        if (!drawEnabled) togglePlay();
                      }}
                      onError={() => {
                        if (videoUrl?.startsWith("blob:")) URL.revokeObjectURL(videoUrl);
                        if (compareUrl) URL.revokeObjectURL(compareUrl);
                        setCompareUrl(null);
                        setVideoUrl(null);
                        setVideoMeta({width: 0, height: 0});
                        setDuration(0);
                        flashToast(sample ? "The sample stopped playing. Choose Reload sample." : "This browser can't play the video. Try an H.264 MP4.");
                      }}
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (sample) v.currentTime = 1.2;
                        setDuration(Number.isFinite(v.duration) ? v.duration : 0);
                        setVideoMeta({
                          width: v.videoWidth || 1920,
                          height: v.videoHeight || 1080,
                        });
                      }}
                      onTimeUpdate={(e) => {
                        const node = e.currentTarget;
                        const tNow = node.currentTime;
                        if (
                          loopRange &&
                          !node.paused &&
                          shouldWrapLoop(tNow, rangeStartSec, rangeEndSec, timelineFps)
                        ) {
                          node.currentTime = rangeStartSec;
                          setCurrentTime(rangeStartSec);
                          if (node.paused) node.play().catch(() => {});
                          return;
                        }
                        setCurrentTime(tNow);
                      }}
                      onEnded={() => {
                        const node = videoRef.current;
                        if (
                          !node ||
                          !loopRange ||
                          !canLoopRange(rangeStartSec, rangeEndSec, timelineFps)
                        ) {
                          return;
                        }
                        node.currentTime = rangeStartSec;
                        setCurrentTime(rangeStartSec);
                        node.play().catch(() => {});
                      }}
                      onPlay={() => setIsPlaying(true)}
                      onPause={e => {setIsPlaying(false); setCurrentTime(e.currentTarget.currentTime);}}
                    />

                    {/* Keep the same v2 decoder and the same canvas geometry across views. */}
                    {compareUrl && (
                      <video
                        ref={compareVideoRef}
                        src={compareUrl}
                        muted
                        playsInline
                        onLoadedMetadata={e => {
                          const v = e.currentTarget;
                          if (v.videoHeight) setCompareRatio(v.videoWidth / v.videoHeight);
                          if (v.videoWidth && v.videoHeight) setCompareSize({width: v.videoWidth, height: v.videoHeight});
                          setCompareDuration(Number.isFinite(v.duration) ? v.duration : 0);
                        }}
                        onError={() => {
                          endComparison();
                          flashToast("The second video could not play. Try an H.264 MP4.");
                        }}
                        style={{
                          left: sideBySide ? "calc(100% + 2px)" : 0,
                          clipPath: compareView === "wipe" ? `inset(0 ${100 - wipePct}% 0 0)` : undefined,
                        }}
                        className={`absolute top-0 w-full h-full object-contain bg-black pointer-events-none ${
                          currentView === "v1" ? "opacity-0" : "opacity-100"
                        }`}
                      />
                    )}

                    {/* Wipe Curtain Handle */}
                    {compareView === "wipe" && compareUrl && (
                      <>
                        <div
                          role="slider"
                          aria-label="Comparison split"
                          aria-valuenow={Math.round(wipePct)}
                          aria-valuetext={`${Math.round(wipePct)}% v2`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            const offsets = {ArrowLeft: -2, ArrowRight: 2, Home: -100, End: 100};
                            if (!Object.hasOwn(offsets, e.key)) return;
                            e.preventDefault();
                            setWipePct(p => Math.max(0, Math.min(100, p + offsets[e.key])));
                          }}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.currentTarget.setPointerCapture(e.pointerId);
                            setIsDraggingWipe(true);
                            updateWipeFromPointer(e.clientX);
                          }}
                          style={{ left: `${wipePct}%` }}
                          className="absolute top-0 bottom-0 -translate-x-1/2 w-7 touch-none cursor-ew-resize z-20 flex items-center justify-center"
                          title="Drag to wipe between v2 (left) and v1 (right)"
                        >
                          <div className="w-0.5 h-full bg-[#72DFA5] shadow-[0_0_8px_rgba(114,223,165,0.8)]" />
                          <div className="absolute w-7 h-7 rounded-full bg-[#0F583D] border border-[#72DFA5] text-[#F2F0EF] flex items-center justify-center shadow-lg">
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Safe-Zone Framing Guides */}
                    {safeGuide !== "off" && (
                      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
                        {safeGuide === "9:16" ? (
                          <>
                            <div className="absolute top-0 left-0 right-0 h-[14%] bg-[#FF4D4D]/15 border-b border-dashed border-[#FF4D4D]/70 flex items-center justify-center text-[10px] font-mono text-white/85">
                              Top 14% header
                            </div>
                            <div className="absolute bottom-0 left-0 right-0 h-[22%] bg-[#FF4D4D]/15 border-t border-dashed border-[#FF4D4D]/70 flex items-center justify-center text-[10px] font-mono text-white/85">
                              Bottom 22% captions &amp; CTA
                            </div>
                            <div className="absolute top-[14%] bottom-[22%] right-0 w-[14%] bg-[#FF4D4D]/15 border-l border-dashed border-[#FF4D4D]/70 flex items-center justify-center text-[10px] font-mono text-white/85">
                              UI
                            </div>
                            <div className="absolute top-[14%] bottom-[22%] left-[6%] right-[14%] border border-dashed border-[#72DFA5]/80" />
                          </>
                        ) : (
                          <>
                            <div className="absolute inset-[5%] border border-dashed border-white/35" />
                            <div className="absolute inset-[10%] border border-dashed border-[#72DFA5]/80 p-1.5 text-[10px] font-mono text-[#72DFA5]">
                              Title safe 90%
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Frame Annotation Overlay Canvas (auto-hides during playback) */}
                    <canvas
                      ref={canvasRef}
                      onPointerDown={handleCanvasPointerDown}
                      onPointerMove={handleCanvasPointerMove}
                      onPointerUp={handleCanvasPointerUp}
                      onPointerLeave={handleCanvasPointerUp}
                      onPointerCancel={handleCanvasPointerUp}
                      className={`absolute inset-0 w-full h-full transition-opacity duration-150 ${
                        isPlaying && !drawEnabled ? "opacity-0" : "opacity-100"
                      } ${
                        drawEnabled
                          ? "z-30 cursor-crosshair pointer-events-auto touch-none"
                          : "z-10 pointer-events-none"
                      }`}
                    />
                  </div>

                  {sideBySide && <div className="relative pointer-events-none self-stretch" style={{width: stageWidth}} />}
                </div>

                {/* Scrub Timeline with Local Audio Waveform + In/Out Highlight + Hover Preview Note Pins */}
                <div className={`px-3.5 pt-2.5 pb-2 border-t ${t.surfaceAlt}`}>
                  {/* Status row: kept off the picture so it never covers guides, marks or the wipe line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1.5 text-[11px] font-mono min-w-0">
                    <span data-testid="time-readout" className={`font-semibold tabular-nums ${t.mintText}`}>
                      {formatTime(viewTime)} / {formatTime(viewDuration)}
                    </span>
                    <span data-testid="frame-readout" className={`tabular-nums ${t.muted}`} title={`Frame index at ${timelineFps} fps`}>
                      f{frameAtTime(viewTime, timelineFps)}
                    </span>
                    {compareUrl && compareView === "single" && (
                      <span className={`px-1.5 rounded border ${flipToV2
                        ? "bg-[#0F583D]/90 text-[#F2F0EF] border-[#72DFA5]/50"
                        : "bg-amber-900/80 text-amber-100 border-amber-400/40"}`}>
                        {flipToV2 ? "AFTER · v2" : "BEFORE · v1"}
                      </span>
                    )}
                    {compareUrl && compareView !== "single" && (
                      <span className={`truncate min-w-0 max-w-full ${t.muted}`} title={`v1: ${videoName} · v2: ${compareName}`}>
                        {compareView === "wipe" ? `Left v2 · ${compareName} | Right v1 · ${videoName}` : `Left v1 · ${videoName} | Right v2 · ${compareName}`}
                      </span>
                    )}
                    {drawEnabled && (
                      <span className="px-1.5 rounded bg-[#0F583D] text-white font-sans font-medium">
                        {activeToolLabel} · Esc to stop
                      </span>
                    )}
                    {waveformNote && !waveformPeaks && <span className={`ml-auto font-sans ${t.muted}`}>{waveformNote}</span>}
                  </div>
                  <div ref={scrubberRef} className={`relative ${waveformPeaks ? "h-10" : "h-7"} flex items-center`}>
                    {waveformPeaks && waveformPeaks.length > 0 && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-1 bottom-1 flex items-center gap-[1px] pointer-events-none rounded-md overflow-hidden px-0.5"
                      >
                        {waveformPeaks.map((amp, i) => {
                          const pct = i / waveformPeaks.length;
                          const played = duration > 0 && pct <= currentTime / duration;
                          return (
                            <span
                              key={i}
                              style={{ height: `${Math.round(amp * 100)}%` }}
                              className={`flex-1 rounded-full transition-colors ${
                                played
                                  ? "bg-[#72DFA5]/55"
                                  : dark
                                    ? "bg-white/15"
                                    : "bg-[#0F583D]/20"
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}
                    {duration > 0 &&
                      notes
                        .filter((n) => n.endTimestampSec && n.endTimestampSec > n.timestampSec)
                        .map((n) => (
                          <div
                            key={`span-${n.id}`}
                            aria-hidden="true"
                            style={{
                              left: `${Math.min(99, Math.max(0, (n.timestampSec / duration) * 100))}%`,
                              width: `${Math.max(0.6, ((Math.min(duration, n.endTimestampSec) - n.timestampSec) / duration) * 100)}%`,
                            }}
                            className={`absolute top-0.5 h-1 rounded-full pointer-events-none z-[6] ${
                              n.resolved
                                ? "bg-[#6B7670]/60"
                                : activeNoteId === n.id
                                  ? "bg-[#72DFA5]"
                                  : "bg-[#72DFA5]/55"
                            }`}
                          />
                        ))}
                    {duration > 0 && rangeStartSec !== null && rangeEndSec !== null && rangeEndSec > rangeStartSec && (() => {
                      const clampedStart = Math.max(0, Math.min(duration, rangeStartSec));
                      const clampedEnd = Math.max(clampedStart, Math.min(duration, rangeEndSec));
                      return (
                      <>
                        <div
                          style={{
                            left: `${(clampedStart / duration) * 100}%`,
                            width: `${((clampedEnd - clampedStart) / duration) * 100}%`,
                          }}
                          className="absolute top-1.5 bottom-1.5 rounded-md bg-[#72DFA5]/25 border border-[#72DFA5]/70 pointer-events-none z-[5]"
                        />
                        {[
                          ["start", "Range in", clampedStart],
                          ["end", "Range out", clampedEnd],
                        ].map(([edge, label, sec]) => (
                          <div
                            key={edge}
                            role="slider"
                            tabIndex={0}
                            aria-label={label}
                            aria-valuemin={0}
                            aria-valuemax={Number(duration.toFixed(3))}
                            aria-valuenow={Number(sec.toFixed(3))}
                            aria-valuetext={preciseTime(sec)}
                            title={`${label}: ${preciseTime(sec)} (drag or use arrow keys)`}
                            style={{ left: `${(sec / duration) * 100}%` }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setDraggingRangeEdge(edge);
                              updateRangeEdgeFromPointer(edge, e.clientX);
                            }}
                            onPointerMove={(e) => {
                              if (draggingRangeEdge === edge) updateRangeEdgeFromPointer(edge, e.clientX);
                            }}
                            onPointerUp={() => {
                              if (draggingRangeEdge === edge) setDraggingRangeEdge(null);
                            }}
                            onPointerCancel={() => {
                              if (draggingRangeEdge === edge) setDraggingRangeEdge(null);
                            }}
                            onKeyDown={(e) => {
                              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
                              e.preventDefault();
                              const step = e.shiftKey ? 1 : 1 / timelineFps;
                              const target =
                                e.key === "Home"
                                  ? 0
                                  : e.key === "End"
                                    ? duration
                                    : sec + (e.key === "ArrowLeft" ? -step : step);
                              applyRangeEdge(edge, target);
                            }}
                            className="absolute top-0 bottom-0 -translate-x-1/2 w-3.5 touch-none cursor-ew-resize z-[25] flex items-center justify-center group"
                          >
                            <span className="w-1.5 h-6 rounded-full bg-[#72DFA5] border border-black/70 shadow-sm group-hover:scale-x-125 transition-transform" />
                          </div>
                        ))}
                      </>
                      );
                    })()}
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.1, duration)}
                      step={0.05}
                      value={currentTime}
                      aria-label="Seek video"
                      aria-valuetext={`${preciseTime(currentTime)} of ${preciseTime(duration)}`}
                      onChange={(e) => seekTo(Number(e.target.value))}
                      className="w-full accent-[#72DFA5] cursor-pointer relative z-10"
                    />
                    {/* Timestamp pins along scrubber with rich hover preview */}
                    {duration > 0 &&
                      notes.map((n) => (
                        <div
                          key={n.id}
                          style={{ left: `${Math.min(98, Math.max(2, (n.timestampSec / duration) * 100))}%` }}
                          className="absolute -top-0.5 -translate-x-1/2 z-20"
                          onMouseEnter={() => setHoveredPinId(n.id)}
                          onMouseLeave={() => setHoveredPinId((id) => (id === n.id ? null : id))}
                        >
                          <button
                            onClick={() => jumpToNote(n)}
                            aria-label={`Jump to ${preciseTime(n.timestampSec)}: ${n.text}`}
                            className={`w-2.5 h-2.5 rounded-full border border-black hover:scale-125 transition block ${
                              n.resolved ? "bg-[#6B7670]" : "bg-[#72DFA5]"
                            }`}
                          />
                          {hoveredPinId === n.id && (
                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap max-w-[240px] truncate px-2 py-1 rounded-md text-[11px] font-mono bg-[#0B0D0C] text-[#F2F0EF] border border-[#3F7F5E] shadow-xl pointer-events-none z-30">
                              {preciseTime(n.timestampSec)} · {n.text}
                            </div>
                          )}
                        </div>
                      ))}
                  </div>

                  {/* Transport + Speed + Draw Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => stepFrame(-1)}
                        className={`p-1.5 rounded-lg border transition active:scale-[0.97] ${t.chip}`}
                        aria-label="Previous frame" title="Previous frame ([)"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={togglePlay}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition active:scale-[0.97] ${t.accentBtn}`}
                        title="Play / Pause (Space)"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlaying ? "Pause" : "Play"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-pressed={isMuted}
                        aria-label={isMuted ? "Unmute audio" : "Mute audio"}
                        title={isMuted ? "Unmute (U)" : "Mute for a visual-only check (U)"}
                        className={`p-1.5 rounded-lg border transition active:scale-[0.97] ${isMuted ? t.accentBtn : t.chip}`}
                      >
                        {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => stepFrame(1)}
                        className={`p-1.5 rounded-lg border transition active:scale-[0.97] ${t.chip}`}
                        aria-label="Next frame" title="Next frame (])"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>

                      <select
                        aria-label="Playback speed"
                        value={playbackRate}
                        onChange={e => setSpeed(Number(e.target.value))}
                        className={`h-7 rounded-lg border text-xs font-mono px-1 cursor-pointer ${t.chip}`}
                      >
                        {SPEEDS.map(s => <option value={s} key={s}>{s}x</option>)}
                      </select>
                      <select
                        aria-label="Timeline frame rate"
                        value={timelineFps}
                        onChange={(e) => setTimelineFps(normalizeTimelineFps(e.target.value))}
                        className={`h-7 rounded-lg border text-xs font-mono px-1 cursor-pointer ${t.chip}`}
                      >
                        {TIMELINE_FPS_OPTIONS.map((fps) => (
                          <option key={fps} value={fps}>
                            {fps} fps
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Drawing Tool Strip */}
                    <div className="flex items-center gap-1 flex-wrap">
                      {/* Safe-Zone Guide Cycle */}
                      <button
                        onClick={() =>
                          setSafeGuide((g) => (g === "off" ? "9:16" : g === "9:16" ? "16:9" : "off"))
                        }
                        aria-label={`Safe-zone guides: ${safeGuide}`}
                        title="Toggle non-destructive safe-zone framing guides (9:16 social / 16:9 title safe)"
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border inline-flex h-7 items-center gap-1 mr-1 transition active:scale-[0.97] ${
                          safeGuide !== "off" ? t.accentBtn : t.chip
                        }`}
                      >
                        <Frame className="w-3 h-3" />
                        <span className={safeGuide === "off" ? "hidden sm:inline" : ""}>{safeGuide === "off" ? "Guides" : safeGuide}</span>
                      </button>
                      {DRAW_TOOLS.map((tool) => {
                        const Icon = tool.icon;
                        const active = drawEnabled && activeTool === tool.id;
                        return (
                          <button
                            key={tool.id}
                            onClick={() => {
                              if (videoRef.current && !videoRef.current.paused) {
                                videoRef.current.pause();
                                syncCompare(videoRef.current.currentTime, false);
                              }
                              if (active) {
                                setDrawEnabled(false);
                              } else {
                                setDrawEnabled(true);
                                setActiveTool(tool.id);
                              }
                            }}
                            aria-pressed={active}
                            aria-label={tool.label}
                            title={`${tool.label} (${tool.shortcut})`}
                            className={`p-1.5 rounded-lg border transition active:scale-[0.97] ${
                              active ? t.accentBtn : t.chip
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}

                      {/* Color swatches */}
                      {drawEnabled && <div className="flex items-center gap-2 px-1">
                        {MARK_COLORS.map((hex) => (
                          <button
                            key={hex}
                            onClick={() => setActiveColor(hex)}
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full border transition ${
                              activeColor === hex
                                ? "ring-2 ring-[#72DFA5] scale-110 border-black"
                                : t.swatchIdle
                            }`}
                            aria-pressed={activeColor === hex}
                            aria-label={`Color ${hex}`}
                          />
                        ))}
                      </div>}

                      {draftMarks.length > 0 && (
                        <>
                          <button
                            onClick={() => setDraftMarks((m) => m.slice(0, -1))}
                            className={`p-1.5 rounded-lg border ${t.chip}`}
                            title="Undo last mark"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDraftMarks([])}
                            className={`p-1.5 rounded-lg border ${t.chip}`}
                            title="Clear marks"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {!sample && <label
                        className={`cursor-pointer p-1.5 rounded-lg border focus-within:ring-2 ${t.chip}`}
                        title="Replace video file"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="video/*"
                          aria-label="Replace video"
                          className="sr-only"
                          onChange={(e) => {
                            handleVideoFile(e.target.files?.[0], false);
                            e.target.value = "";
                          }}
                        />
                      </label>}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Auto-Timestamped Feedback Composer */}
          {videoUrl && <div className={`rounded-2xl border p-3 ${t.surface}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={jumpRef}
                  type="text"
                  aria-label="Jump to time"
                  aria-invalid={jumpError}
                  title="Go to time (G). Enter minutes:seconds or elapsed seconds, then press Enter."
                  value={jumpTime ?? (isPlaying ? formatTime(currentTime) : preciseTime(currentTime))}
                  maxLength={16}
                  onFocus={e => {
                    pauseForNote();
                    setJumpTime(preciseTime(videoRef.current?.currentTime));
                    e.target.select();
                  }}
                  onChange={e => {setJumpTime(e.target.value); setJumpError(false);}}
                  onBlur={() => {setJumpTime(null); setJumpError(false);}}
                  onKeyDown={e => {
                    if (e.key === "Escape") return e.currentTarget.blur();
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    const time = parseReviewTime(e.currentTarget.value, duration);
                    if (time === null) {
                      setJumpError(true);
                      flashToast(`Use seconds or mm:ss, up to ${formatTime(duration)}.`);
                      return;
                    }
                    seekTo(time);
                    e.currentTarget.blur();
                  }}
                  className={`w-[5.75rem] text-center h-7 rounded-lg text-xs font-mono font-semibold border tabular-nums cursor-text hover:border-[#72DFA5] focus:border-[#72DFA5] ${t.timeBadge}`}
                />
                {rangeStartSec !== null && (
                  <span className={`text-xs font-mono ${t.mintText}`}>
                    {preciseTime(rangeStartSec)}{rangeEndSec !== null ? ` → ${preciseTime(rangeEndSec)}` : " →"}
                  </span>
                )}

                {videoUrl && !showRange && (
                  <button
                    type="button"
                    onClick={() => setRangeOpen(true)}
                    className={`text-[11px] px-2 py-0.5 rounded-md border ${t.chip}`}
                    title="Mark a range with In and Out (I and O)"
                  >
                    Range
                  </button>
                )}
                {videoUrl && showRange && (
                  <>
                    <button
                      onClick={markRangeIn}
                      className={`text-[11px] px-2 py-0.5 rounded-md border font-mono ${
                        rangeStartSec !== null ? t.accentBtn : t.chip
                      }`}
                      title="Mark In point (I)"
                    >
                      In
                    </button>
                    <button
                      onClick={markRangeOut}
                      className={`text-[11px] px-2 py-0.5 rounded-md border font-mono ${
                        rangeEndSec !== null ? t.accentBtn : t.chip
                      }`}
                      title="Mark Out point (O)"
                    >
                      Out
                    </button>
                    <button
                      type="button"
                      onClick={toggleLoop}
                      aria-pressed={loopRange}
                      title="Loop the marked In/Out range (K)"
                      className={`text-[11px] px-2 py-0.5 rounded-md border font-mono inline-flex items-center gap-1 ${
                        loopRange ? t.accentBtn : t.chip
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      Loop
                    </button>
                    {(rangeStartSec !== null || rangeEndSec !== null) && (
                      <button
                        onClick={() => {
                          setRangeStartSec(null);
                          setRangeEndSec(null);
                          setLoopRange(false);
                          setRangeOpen(false);
                        }}
                        className={`text-[11px] px-1.5 py-0.5 rounded-md border ${t.chip}`}
                      >
                        Clear
                      </button>
                    )}
                  </>
                )}

                {draftMarks.length > 0 && (
                  <span className={`text-xs font-medium ${t.mintText}`}>
                    {draftMarks.length} screen {draftMarks.length === 1 ? "mark" : "marks"} attached
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChecklistOpen(o => !o)}
                  aria-expanded={checklistOpen}
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border transition ${checklistOpen ? t.segOn : t.chip}`}
                  title="What to check in a cut. Pick an item to start a note."
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Checklist</span>
                </button>
                <button
                  onClick={() => (isDictating ? stopDictation() : startDictation())}
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border transition ${
                    isDictating ? "bg-[#FF4D4D] text-white border-[#FF4D4D]" : t.chip
                  }`}
                  aria-label={isDictating ? "Stop dictation" : "Voice"}
                  title="Click or hold V to dictate voice feedback"
                >
                  {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isDictating ? "Listening..." : "Voice"}</span>
                </button>
                {aiMode && <button
                  onClick={() => { pauseForNote(); setBikeOpen(b => !b); }}
                  aria-label="Save a rule"
                  aria-expanded={bikeOpen}
                  className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border transition ${
                    bikeOpen ? t.segOn : t.chip
                  }`}
                  title="Turn this note into a rule your AI editor keeps for every video"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Save a rule</span>
                </button>}
              </div>
            </div>

            {currentQuote && (
              <div className={`mb-2.5 px-3 py-1.5 rounded-lg text-xs border ${t.surfaceAlt} ${t.muted}`}>
                Spoken line: <span className="italic">"{currentQuote}"</span>
              </div>
            )}

            <textarea
              ref={noteInputRef}
              aria-label="New note"
              onFocus={pauseForNote}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  addNote();
                }
              }}
              rows={2}
              placeholder="What should change here?"
              className={`block w-full rounded-xl border px-3 py-2 text-sm outline-none resize-none ${t.input}`}
            />

            {checklistOpen && (
              <div className={`mt-2.5 p-2.5 rounded-xl border ${t.surfaceAlt}`}>
                <p className={`text-[11px] mb-1.5 ${t.muted}`}>What to check in a cut. Pick one to start a note.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {REVIEW_CHECKLIST.map(item => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setNoteCategory(item.category);
                        setNoteText(prev => (prev.trim() ? prev : `${item.label}: `));
                        noteInputRef.current?.focus();
                      }}
                      className={`text-left text-[11px] px-2 py-1 rounded-md border transition hover:border-[#72DFA5] ${t.chip}`}
                    >
                      <span className="font-semibold">{item.label}</span> <span className={t.muted}>{item.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {aiMode && bikeOpen && (
              <div className={`mt-2.5 p-3 rounded-xl border grid grid-cols-1 gap-2 ${t.surfaceAlt}`}>
                <label className="grid gap-1 text-[11px] font-medium">
                  What went wrong
                  <input
                    maxLength={600}
                    value={bikeFailed}
                    aria-label="What failed?"
                    onChange={(e) => setBikeFailed(e.target.value)}
                    placeholder="Long pause before the punchline"
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-normal outline-none ${t.input}`}
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium">
                  Why it hurts the viewer
                  <input
                    maxLength={600}
                    value={bikeWhy}
                    aria-label="Why does it hurt the viewer?"
                    onChange={(e) => setBikeWhy(e.target.value)}
                    placeholder="The joke lands late"
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-normal outline-none ${t.input}`}
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium">
                  Rule for every video
                  <input
                    maxLength={600}
                    value={bikeRule}
                    aria-label="Permanent rule"
                    onChange={(e) => setBikeRule(e.target.value)}
                    placeholder="Always cut pauses over 0.3 s before a punchline"
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-normal outline-none ${t.input}`}
                  />
                </label>
              </div>
            )}

            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <select aria-label="Note category" value={noteCategory} onChange={e => setNoteCategory(e.target.value)}
                className={`text-xs font-medium rounded-lg border px-2 py-1.5 ${t.input}`}>
                {CATEGORIES.map(cat => <option value={cat.id} key={cat.id}>{cat.label}</option>)}
              </select>
              <details className="text-xs min-w-0"><summary className={`py-1.5 cursor-pointer ${t.muted}`}>Quick fixes</summary>
              <div className="flex flex-wrap gap-1">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setNoteCategory(chip.category);
                    setNoteText((prev) => (prev.trim() ? `${prev.trim()} ${chip.text}` : chip.text));
                    noteInputRef.current?.focus();
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] border transition active:scale-[0.97] ${t.surfaceAlt} ${t.muted} hover:border-[#72DFA5]`}
                >
                  + {chip.label}
                </button>
              ))}
              </div></details>
              <button
                onClick={addNote}
                title="Add note (Cmd/Ctrl + Enter)"
                disabled={!noteText.trim() && draftMarks.length === 0}
                className={`ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition active:scale-[0.97] disabled:opacity-40 ${t.accentBtn}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add note</span>
              </button>
            </div>
          </div>}
        </section>

        {/* RIGHT: Queued Feedback List + 1-Click Master Claude Prompt */}
        {!empty && <section className="lg:col-span-5 min-w-0 flex flex-col gap-3">
          {/* Notes List */}
          <div className={`rounded-2xl border p-4 flex-1 flex flex-col min-h-[220px] max-h-[515px] ${t.surface}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h2 className="text-sm font-semibold">
                Notes{" "}
                <span className={`font-mono text-xs tabular-nums ${t.muted}`}>
                  {openNotes.length} open
                </span>
              </h2>
              <div className="flex items-center gap-1.5">
                {notes.some((n) => n.resolved) && (
                  <button
                    onClick={() => setHideResolved((h) => !h)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      hideResolved ? t.accentBtn : t.chip
                    }`}
                    title="Hide or show resolved notes" aria-pressed={hideResolved}
                  >
                    {hideResolved ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{hideResolved ? "Show all" : "Hide done"}</span>
                  </button>
                )}
                {!sample && <button
                  onClick={() => importJsonRef.current?.click()}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border ${t.chip}`}
                  title="Import notes from a Vibe Feedback or vibe-note JSON file"
                >
                  <Upload className="w-3 h-3" />
                  <span>Import</span>
                </button>}
                {notes.length > 0 && (
                  <div className="relative" ref={exportMenuRef}>
                    <button
                      type="button"
                      onClick={() => setExportMenuOpen((o) => !o)}
                      aria-expanded={exportMenuOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border ${
                        exportMenuOpen ? t.accentBtn : t.chip
                      }`}
                      title="Notes for AI, frames, Resolve markers, CSV or a contact sheet"
                    >
                      {copiedId === "json" || copiedId === "edl" || copiedId === "csv" ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Export</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    {exportMenuOpen && (
                      <div
                        role="menu"
                        className={`absolute right-0 mt-1.5 w-60 rounded-xl border shadow-xl p-1 z-30 ${t.surface}`}
                      >
                        {[
                          {label: "Notes for AI (.json)", icon: Braces, run: () => downloadJsonExport(false),
                            title: "Every note in the shared vibe-note format. Vibe Edit and any AI can read it."},
                          ...(notes.some(n => n.annotatedPng) ? [
                            {label: "Notes with frames (.json)", icon: ImageIcon, run: () => downloadJsonExport(true),
                              title: "The same notes with each marked frame inside the file. Import it to pick up later."},
                            {label: "All frames (.zip)", icon: FileArchive, run: downloadFramesZip,
                              title: "Every marked frame as a JPEG, plus the notes file, in one zip."},
                          ] : []),
                          {label: "Markers (.edl)", icon: Clapperboard, run: downloadEdlExport, disabled: !openNotes.length,
                            title: "Open notes as DaVinci Resolve timeline markers"},
                          {label: "Markers (.csv)", icon: FileSpreadsheet, run: downloadCsvExport, disabled: !openNotes.length,
                            title: "Open notes as a spreadsheet"},
                          ...(annotatedOpenCount > 0 ? [
                            {label: "Contact sheet (.jpg)", icon: LayoutGrid, run: downloadContactSheetExport,
                              title: `One image with the ${annotatedOpenCount} marked ${annotatedOpenCount === 1 ? "frame" : "frames"} of open notes`},
                          ] : []),
                        ].map(item => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.label}
                              type="button"
                              role="menuitem"
                              disabled={item.disabled}
                              title={item.title}
                              onClick={item.run}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition disabled:opacity-40 ${
                                dark ? "hover:bg-[#1C211F]" : "hover:bg-[#F2F0EF]"
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {notes.length > 0 && <div className="flex gap-2 mb-3">
              <input type="search" placeholder="Search notes" aria-label="Search notes"
                title="Search notes, speech, type, time, cut or rule. Enter for next match, Shift + Enter for previous, Escape to clear"
                value={query} onChange={e => setQuery(e.target.value)}
                onKeyDown={event => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    stepNote(event.shiftKey ? -1 : 1);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setQuery("");
                    setCategoryFilter("");
                  }
                }}
                className={`rounded-lg border min-w-0 w-full px-2.5 py-2 text-xs ${t.input}`}/>
              <select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
                className={`rounded-lg border max-w-[35%] px-1.5 py-1 text-xs ${t.input}`}>
                <option value="">All types</option>
                {CATEGORIES.filter(cat => notes.some(n => n.category === cat.id)).map(cat => <option key={cat.id} value={cat.id}>{cat.label}</option>)}
              </select>
              {[-1,1].map(dir => <button key={dir} disabled={!visibleNotes.length} aria-label={dir < 0 ? "Previous note" : "Next note"} onClick={() => stepNote(dir)}
                className={`py-1 px-2 text-sm rounded-lg border disabled:opacity-40 ${t.chip}`}>{dir < 0 ? "↑" : "↓"}</button>)}
            </div>}
            {(query || categoryFilter) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                <span role="status" className={t.muted}>
                  {visibleNotes.length} {visibleNotes.length === 1 ? "match" : "matches"}
                  {query && visibleNotes.length > 0 && <span className="hidden sm:inline"> · Enter to jump</span>}
                </span>
                <button onClick={() => {setQuery(""); setCategoryFilter("");}} className={t.mintText}>Clear filters</button>
              </div>
            )}
            {recoveryConflict && (
              <div role="alert" className={`mb-2 text-xs rounded-lg border p-2 ${t.surfaceAlt}`}>
                <p>This review isn't saved. Export JSON to keep it or replace the browser copy.</p>
                <button className={`mt-1 underline ${t.mintText}`} onClick={() => {
                  // A newer write in another tab will fail the comparison and ask again.
                  savedHere.current = recoveryConflict.current;
                  setNotes(list => [...list]);
                }}>Replace saved review</button>
              </div>
            )}
            {undoVisible && <button onClick={restoreDeleted} className={`text-xs text-left mb-2 ${t.mintText}`}>Undo deletion</button>}
            {visibleNotes.length === 0 ? (
              <div className={`flex-1 flex flex-col items-center justify-center text-center py-6 ${t.muted}`}>
                <p className="text-xs max-w-xs">
                  {notes.length && (query || categoryFilter) ? "No matching notes." : notes.length > 0
                    ? "All queued notes are marked resolved."
                    : "Press N or click the note box to pause. Type a fix or mark the frame, then add your note."}
                </p>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1">
                {visibleNotes.map(n => (
                  <div
                    key={n.id}
                    data-current-note={activeNoteId === n.id}
                    className={`rounded-xl border p-2.5 transition ${t.surfaceAlt} ${
                      activeNoteId === n.id
                        ? dark
                          ? "border-[#72DFA5]/70"
                          : "border-[#0F583D]/65"
                        : ""
                    } ${n.resolved ? "opacity-55" : ""}`}
                  >
                    {n.sourceCut && n.sourceCut !== videoName && (
                      <p className={`mb-1 truncate text-xs ${t.mintText}`} title={n.sourceCut}>Reviewed · {n.sourceCut}</p>
                    )}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        onClick={() => jumpToNote(n)}
                        className="text-left flex items-center gap-1.5 hover:opacity-85"
                      >
                        <span className={`text-[11px] font-mono font-semibold ${t.muted}`} aria-label={`Note ${numbers.get(n.id)}`}>
                          #{numbers.get(n.id)}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold border tabular-nums ${t.timeBadge}`}>
                          {preciseTime(n.timestampSec)}
                          {n.endTimestampSec ? ` -> ${preciseTime(n.endTimestampSec)}` : ""}
                        </span>
                        <span className={`text-[11px] uppercase tracking-wide font-semibold ${t.muted}`}>
                          {categoryLabel(n.category)}
                        </span>
                        {n.marks?.length > 0 && (
                          <span className={`text-[11px] ${t.markCount}`}>
                            · {n.marks.length} mark{n.marks.length > 1 ? "s" : ""}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => beginNoteEdit(n)}
                          className={`p-1 rounded border ${editingNoteId === n.id ? t.accentBtn : t.chip}`}
                          title="Edit note text"
                          aria-label={`Edit note at ${preciseTime(n.timestampSec)}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => toggleResolved(n.id)}
                          className={`p-1 rounded border ${n.resolved ? t.accentBtn : t.chip}`}
                          title={n.resolved ? "Mark as open" : "Mark as resolved"}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                        </button>
                        {n.annotatedPng && (
                          <button
                            onClick={() =>
                              downloadPng(
                                n.annotatedPng,
                                frameFileName(numbers.get(n.id), n.markedAtSec ?? n.timestampSec, n.annotatedPng)
                              )
                            }
                            className={`p-1 rounded border ${t.chip}`}
                            title="Download marked frame"
                            aria-label={`Download marked frame for note ${numbers.get(n.id)}`}
                          >
                            <ImageIcon className="w-3 h-3" />
                          </button>
                        )}
                        {aiMode && <button
                          onClick={() => togglePromoteRule(n.id)}
                          className={`p-1 rounded border ${
                            n.promotedToRule ? t.accentBtn : t.chip
                          }`}
                          title={
                            n.promotedToRule
                              ? "Included in Learning Pass permanent rules"
                              : "Promote to permanent rule"
                          }
                        >
                          <ShieldCheck className="w-3 h-3" />
                        </button>}
                        <button
                          onClick={() => removeNote(n.id)}
                          className={`p-1 rounded border ${t.chip}`}
                          title="Delete note"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {editingNoteId === n.id ? (
                      <textarea
                        autoFocus
                        rows={2}
                        aria-label="Edit note text"
                        maxLength={2000}
                        value={editingDraft}
                        onChange={(e) => setEditingDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelNoteEdit();
                          } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            commitNoteEdit(n);
                          }
                        }}
                        onBlur={() => commitNoteEdit(n)}
                        className={`mt-1.5 w-full rounded-lg border px-2 py-1.5 text-xs outline-none resize-none ${t.input}`}
                      />
                    ) : (
                      <p
                        className={`text-sm break-words mt-1.5 leading-relaxed ${n.resolved ? "line-through" : ""}`}
                        onDoubleClick={() => beginNoteEdit(n)}
                      >
                        {n.text}
                      </p>
                    )}
                    {n.spokenQuote && (
                      <p className={`text-[11px] mt-1 italic truncate ${t.muted}`}>
                        "{n.spokenQuote}"
                      </p>
                    )}
                    {n.annotatedPng && (
                      <img
                        src={n.annotatedPng}
                        alt={`Annotated frame at ${preciseTime(n.timestampSec)}`}
                        onClick={() => jumpToNote(n)}
                        className="mt-2 rounded-lg border border-white/10 max-h-24 cursor-pointer object-cover"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {notes.length > 0 && <div className={`rounded-2xl border p-4 flex flex-col ${t.surface}`}>
            <label className={`mb-3 grid gap-1 text-[11px] font-medium ${t.muted}`}>
              Goal for this cut (optional)
              <input aria-label="Revision goal" placeholder="Hook in two seconds, captions readable on a phone" value={projectGoal} maxLength={300}
                onChange={e => setProjectGoal(e.target.value)} className={`rounded-lg border px-3 py-2 text-sm font-normal ${t.input}`} />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div
                role="group"
                aria-label="Editor mode"
                className={`inline-flex items-center rounded-lg border overflow-hidden ${
                  dark ? "border-[#2C3531]" : "border-[#D7D2CE]"
                }`}
              >
                {EDITOR_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={editorMode === m.id}
                    onClick={() => setEditorMode(m.id)}
                    title={m.id === "ai" ? "Structured notes with screen positions for an AI editor" : "Plain notes for a person, ready for chat or email"}
                    className={`px-2.5 py-1 text-[11px] font-medium transition border-0 rounded-none ${
                      editorMode === m.id ? t.segOn : t.chip
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                disabled={promptTab === "feedback" && !openNotes.length}
                onClick={() => copyText(activePromptText, promptTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition active:scale-[0.97] disabled:opacity-50 ${t.accentBtn}`}
              >
                {copiedId === promptTab ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{promptTab === "rules" ? "Copy rules" : openNotes.length ? `Copy notes (${openNotes.length})` : "All resolved"}</span>
                  </>
                )}
              </button>
            </div>

            {aiMode && (
              <div className="flex items-center gap-1 mb-1.5">
                {[["feedback", "Review brief"], ["rules", "Learning Pass"]].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setActivePromptTab(id)}
                    aria-pressed={activePromptTab === id}
                    title={id === "rules" ? "Rules your AI editor should keep for every video" : "The notes to fix in this cut"}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition inline-flex items-center gap-1 ${
                      activePromptTab === id ? t.segOn : t.chip
                    }`}
                  >
                    {id === "rules" && <BookOpen className="w-3 h-3" />}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}

            <details><summary className={`text-xs cursor-pointer py-1 ${t.muted}`}>Preview {promptTab === "feedback" ? "all open notes" : "rules"}</summary>
            <pre
              className={`rounded-xl border p-3 text-[11px] font-mono leading-relaxed overflow-auto max-h-56 whitespace-pre-wrap ${t.surfaceAlt}`}
            >
              {activePromptText}
            </pre></details>
            {inClaude && <div className="text-xs mt-1"><WantMore t={t} copyText={copyText} copiedId={copiedId} /></div>}
          </div>}
          {!sample && (saveHint || !remember) && <div className={`flex flex-wrap gap-2 text-xs px-2 ${t.muted}`}>
            <span role="status">{remember ? saveHint : "Recovery off. Export notes before leaving."}</span>
            {remember && savedHere.current && !recoveryConflict &&
              <button className="underline" onClick={askClearRecovery}>Clear saved review</button>}
            {!remember && <button className="underline" onClick={() => setRemember(true)}>Enable recovery</button>}
          </div>}
        </section>}
      </main>

      <dialog ref={clearDialog} aria-label="Clear browser copy" style={{color: "inherit"}} onClose={() => {clearCandidate.current = null;}}
        className={`m-auto rounded-xl border p-5 w-[min(92vw,26rem)] backdrop:bg-black/60 ${t.surfaceAlt}`}>
        <h2 className="font-semibold">Clear the saved review?</h2>
        <p className={`my-3 text-sm ${t.muted}`}>This removes saved notes and marked frames from this browser and turns off recovery until reload. Your open work, videos and exported files stay in place.</p>
        <div className="flex justify-end gap-3">
          <button autoFocus className={`rounded-lg border px-3 py-2 ${t.chip}`} onClick={() => clearDialog.current?.close()}>Cancel</button>
          <button className={`rounded-lg border px-3 py-2 ${t.chip}`} onClick={clearRecovery}>Clear browser copy</button>
        </div>
      </dialog>
      {statusToast && (
        <div role="status" className={`fixed bottom-4 right-4 z-50 max-w-[min(26rem,calc(100vw-2rem))] break-words px-3.5 py-2 rounded-xl text-xs font-medium bg-[#0F583D] text-[#F2F0EF] border border-[#72DFA5]/40 shadow-lg flex items-center gap-3 ${statusToast.action ? "" : "pointer-events-none"}`}>
          <span>{statusToast.msg}</span>
          {statusToast.action && (
            <button type="button" onClick={() => { statusToast.action.run(); setStatusToast(null); }}
              className="shrink-0 rounded-md border border-[#72DFA5]/60 px-2 py-0.5 font-semibold hover:bg-[#176E4E]">
              {statusToast.action.label}
            </button>
          )}
        </div>
      )}

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-labelledby="shortcuts-title"
            className={`max-w-lg w-full max-h-[90svh] overflow-y-auto rounded-2xl border p-4 ${t.surface}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 id="shortcuts-title" className="text-sm font-semibold">Keyboard Shortcuts</h3>
              <button
                onClick={() => setShortcutsOpen(false)}
                className={`p-1.5 rounded-lg border ${t.chip}`}
                aria-label="Close shortcuts" autoFocus
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
              {[
                ["Space", "Play or pause video"],
                ["[ / ] or , / .", "Step 1 frame back or forward at the timeline frame rate"],
                ["< / > (Shift + , / .)", "Jump to previous or next queued note"],
                ["R", "Mark active queued note resolved or open"],
                ["J / L", "Jump 5 seconds back or forward"],
                ["K", "Loop the marked In/Out range"],
                ["U", "Mute or unmute for a visual-only check"],
                ["I / O", "Mark range In and Out timestamps"],
                ["Cmd/Ctrl + Z", "Undo the last screen mark, or restore the last deleted note"],
                ["\\", "Flip instantly between v1 and v2"],
                ["C / P / B / A / M", "Circle, Freehand, Box, Arrow, or Pin markup"],
                ["Esc", "Stop drawing, or close a menu or window"],
                ["Hold V", "Dictate a voice feedback note"],
                ["N", "Pause and jump straight to note input"],
                ["G", "Go to a time in the video"],
                ["Cmd/Ctrl + Enter", "Add note to queue"],
                ["?", "Toggle this keyboard shortcuts modal"],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg border ${t.surfaceAlt}`}
                >
                  <kbd className={`px-1.5 py-0.5 rounded text-[11px] font-mono border ${t.timeBadge}`}>
                    {k}
                  </kbd>
                  <span className={t.muted}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className={`max-w-3xl w-full rounded-2xl border p-4 ${t.surface}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold">{lightboxImage.filename}</h3>
                <p className={`text-xs ${t.muted}`}>
                  Right-click the image and choose Copy Image, or drag it into your chat or editor.
                </p>
              </div>
              <button
                onClick={() => setLightboxImage(null)}
                className={`p-1.5 rounded-lg border ${t.chip}`}
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.dataUrl}
              alt={lightboxImage.filename}
              className="w-full rounded-xl border border-white/10 max-h-[70vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}

#!/usr/bin/env node
/**
 * Install the vibe-feedback skill into your AI's skills folder.
 *
 *   npm run install-skill -- --dry-run          show what would change, write nothing
 *   npm run install-skill                       install into each AI found on this computer
 *   npm run install-skill -- --dest ~/.claude/skills   install into one folder
 *
 * An edited copy is never overwritten in place: it moves to ~/.vibe-feedback/backups first.
 * Each install gets checkout.txt with this repo's folder, so the skill can find app/index.html later.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "skills", "vibe-feedback");
const NAME = "vibe-feedback";
const POINTER = "checkout.txt";

function parseArgs(argv) {
  const opts = { dests: [], dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--dest") opts.dests.push(argv[++i]);
    else if (arg.startsWith("--dest=")) opts.dests.push(arg.slice(7));
    else throw new Error(`Unknown option ${arg}. Run with --help.`);
  }
  return opts;
}

function expandHome(p, home) {
  return p === "~" ? home : p.startsWith("~/") ? path.join(home, p.slice(2)) : path.resolve(p);
}

// One skills folder per AI that is already set up on this computer.
export function defaultDestinations(home) {
  const found = [".claude", ".agents", ".codex"]
    .filter((dir) => fs.existsSync(path.join(home, dir)))
    .map((dir) => path.join(home, dir, "skills"));
  return found.length ? found : [path.join(home, ".agents", "skills")];
}

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full, base);
    return entry.name === POINTER || entry.name === ".DS_Store" ? [] : [path.relative(base, full)];
  }).sort();
}

function sameTree(a, b) {
  const left = listFiles(a);
  const right = listFiles(b);
  return left.length === right.length && left.every((file, i) =>
    file === right[i] && fs.readFileSync(path.join(a, file)).equals(fs.readFileSync(path.join(b, file))));
}

export function install({ home = os.homedir(), dests = [], dryRun = false, log = console.log, now = new Date() } = {}) {
  const targets = (dests.length ? dests.map((d) => expandHome(d, home)) : defaultDestinations(home));
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
  const pointer = `${ROOT}\n`;
  const report = [];
  for (const skillsDir of targets) {
    const target = path.join(skillsDir, NAME);
    let action;
    if (!fs.existsSync(target)) action = "install";
    else if (sameTree(SOURCE, target)) action = "current";
    else action = "update";
    const backup = action === "update"
      ? path.join(home, ".vibe-feedback", "backups", stamp, path.basename(path.dirname(skillsDir)) || "skills", NAME)
      : null;
    report.push({ target, action, backup });
    if (action === "install") log(`${dryRun ? "Would install" : "Installing"} ${target}`);
    if (action === "current") log(`${target} is already current${dryRun ? "" : ". Refreshing checkout.txt"}`);
    if (action === "update") log(`${dryRun ? "Would update" : "Updating"} ${target}. Your copy ${dryRun ? "would move" : "moves"} to ${backup}`);
    if (dryRun) continue;
    if (backup) {
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.renameSync(target, backup);
    }
    if (action !== "current") {
      fs.mkdirSync(skillsDir, { recursive: true });
      fs.cpSync(SOURCE, target, { recursive: true });
    }
    fs.writeFileSync(path.join(target, POINTER), pointer, "utf8");
  }
  if (dryRun) log("Dry run. Nothing was written. Run again without --dry-run to install.");
  else log("Done. Restart your AI app or start a new session so it loads the skill.");
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, ""));
    } else {
      install(opts);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

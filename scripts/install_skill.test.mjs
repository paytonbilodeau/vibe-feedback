import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { install, defaultDestinations } from "./install_skill.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const quiet = () => {};

test("installs into each AI found, writes the checkout path, and dry run writes nothing", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "vf-home-"));
  try {
    assert.deepEqual(defaultDestinations(home), [path.join(home, ".agents", "skills")]);
    fs.mkdirSync(path.join(home, ".claude"));
    fs.mkdirSync(path.join(home, ".codex"));
    const dry = install({ home, dryRun: true, log: quiet });
    assert.deepEqual(dry.map((r) => r.action), ["install", "install"]);
    assert.equal(fs.existsSync(path.join(home, ".claude", "skills")), false);

    install({ home, log: quiet });
    for (const dir of [".claude", ".codex"]) {
      const skill = path.join(home, dir, "skills", "vibe-feedback");
      assert.ok(fs.existsSync(path.join(skill, "SKILL.md")));
      assert.ok(fs.existsSync(path.join(skill, "references", "review-principles.md")));
      assert.equal(fs.readFileSync(path.join(skill, "checkout.txt"), "utf8").trim(), ROOT);
    }
    assert.deepEqual(install({ home, log: quiet }).map((r) => r.action), ["current", "current"]);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("an edited copy moves to a backup outside the skills folder before updating", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "vf-home-"));
  try {
    const dest = path.join(home, "skills");
    install({ home, dests: [dest], log: quiet });
    const skillFile = path.join(dest, "vibe-feedback", "SKILL.md");
    fs.appendFileSync(skillFile, "\nMy own rule.\n");
    const [result] = install({ home, dests: [dest], log: quiet, now: new Date("2026-01-02T03:04:05Z") });
    assert.equal(result.action, "update");
    assert.ok(result.backup.startsWith(path.join(home, ".vibe-feedback", "backups")));
    assert.match(fs.readFileSync(path.join(result.backup, "SKILL.md"), "utf8"), /My own rule/);
    assert.doesNotMatch(fs.readFileSync(skillFile, "utf8"), /My own rule/);
    assert.deepEqual(fs.readdirSync(dest), ["vibe-feedback"]);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("the npm script runs with a throwaway home", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "vf-home-"));
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, "scripts", "install_skill.mjs"), "--dry-run"],
      { env: { ...process.env, HOME: home }, encoding: "utf8" });
    assert.match(out, /Would install .*\.agents.skills.vibe-feedback/);
    assert.match(out, /Nothing was written/);
    assert.deepEqual(fs.readdirSync(home), []);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

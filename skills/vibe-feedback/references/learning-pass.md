# Post-Edit Learning Pass and Bike Method Guide

The biggest unlock in AI video editing is not writing a better one-off prompt. It is turning every finished video into cleaner skills, sharper rules, and a taste library so your AI editor stops repeating the same mistakes.

Run this learning pass right after an edit is approved (whether it took multiple rounds or nailed the cut on pass one), while the chat history, feedback notes, and timeline versions are still intact.

---

## 1. The Bike Method Rule Format

Every recurring mistake (or repeatable win) promoted out of a project gets a dated entry in `.vibe-feedback/rules.md` or the owning editing skill:

```markdown
### [YYYY-MM-DD] Short Rule Name (Scope: short-form / long-form / style name)
- **Observed Failure (or Approved Win):** What specifically happened at [version @ MM:SS.d].
- **Viewer Impact:** Why it hurt (or helped) watchability, comprehension, or polish.
- **Permanent Rule:** When [concrete situation], do [exact action], because [reason].
- **Verification Check:** How to verify before handing off the next edit (measurable number or yes/no visual/audio check).
- **Exceptions:** When this rule should NOT apply (if any).
```

Rules to enforce when writing rules:
- **Never write vague taste adjectives** ("make it cleaner," "more engaging," "better pacing"). State the observable trigger, exact action, and check.
- **Add hard negative constraints when edits get noisy.** If an edit went off the rails, save clear boundary rules (for example: no extra film grain, no floating cutouts, one moving element at a time, captions never over proof assets) instead of piling on new effect requests.
- **Train on hooks and small clips first.** When dialing in a new AI editing skill (sound density, logo scale, color palette, pacing), lock rules on 20s-40s hooks before running full-length videos so rules compound cheaply.
- **Separate one-offs from standing preferences.** A one-off is tied to this single video (one clip crop, one song, one special pause). A standing rule is either something the creator said applies from now on, a verified technical safeguard, or an issue corrected more than once.
- **Scope honestly.** Never leak a short-form rule into long-form, or one editing style's taste into a different style.
- **Edit or delete before appending (anti-bloat rule).** Before adding a new rule, read the existing skill and `rules.md`. If an older instruction caused the mistake or conflicts with the new evidence, **edit or remove that old line first**. A skill should never hold two contradicting answers to the same question.

---

## 2. Keep a Taste Library (`TASTE.md`)

Rules prevent technical and pacing mistakes; a **Taste Library** captures creative verdicts so your AI starts from what you already like instead of resetting to generic defaults.

Log 2-4 lines after creative reviews across four buckets:
- **Music beds:** approved energy/instrumentation vs rejected vibes ("too sleepy," "too corporate").
- **Motion styles and beats:** exact visual moves that earned praise vs patterns that felt repetitive or rushed.
- **Sound effects:** signature accents to keep vs noisy or off-beat habits to drop.
- **Thumbnails and covers:** winning framing, text hierarchy, and portrait standards vs over-processed rejects.

---

## 3. Maintain One 15-Line Pre-Edit Checklist

Long lesson logs are great for history, but an AI editor needs a fast operational guardrail at the start of every run. Keep one linked **Pre-Edit Checklist (15 lines maximum)** built strictly from active rules:

```markdown
# Pre-Edit Checklist (Max 15 Lines)
1. Confirm format (16:9 or 9:16), probed source FPS, target style, and protected media spans.
2. Preserve the opening hook, premise, and payoff before trimming takes.
3. Measure cut joins on real sound edges relative to room tone; check both sides of each join together.
4. Remove unheard false starts, micro-slivers (<8 frames), stray clicks, and format-unwanted breaths without clipping word endings.
5. Keep screen demos readable (action + result) while cutting idle waits and spinners.
6. Run dialogue audio mastering once on the locked clean master; keep ordinary speech centered mono.
7. Time motion graphics and captions strictly from the locked edit's real word timestamps.
8. Keep every graphic still while viewers read key text/stats; cut back to speaker once a beat finishes.
9. Limit full-frame wipes to major transitions (about 1/min max, never back-to-back).
10. Vary visual beat layouts so consecutive scenes do not repeat one card template.
11. Keep all 9:16 text and graphic ink clear of top 14%, bottom 22%, and right 14% platform UI zones.
12. Derive emphasis SFX directly from animation/cut frames; remove orphaned sounds after edits.
13. Correct exposure, white balance, and skin before creative looks; protect authentic screen colors.
14. Inspect contiguous frames (+/-0.5s) around changed cuts/transitions and verify every briefed timestamp visually.
15. Run technical export checks and state honestly what was watched/heard vs only technically checked.
```

Every few projects, consolidate: merge duplicates, drop rules that never fired, and keep the checklist at 15 lines or fewer.

---

## 4. Evergreen Post-Edit Retrospective Prompt (Copy and Paste)

Run this prompt in the same AI chat or project folder right after approving a finished video:

```text
We just finished editing [PROJECT NAME]. Before starting the next video, run a complete post-edit learning pass so my AI video editor and editing skills improve next time. This is a learning pass only: do not modify the approved video, timeline, or published files.

1. Gather real evidence (oldest to newest):
- Read our full feedback history, timestamped revision briefs, and exact notes from this project.
- Compare the first draft with the approved final (cut list, timeline diff, overlays, audio, color, captions, packaging).

2. Measure instead of guessing:
- For every meaningful change between v1 and final, record the timestamp/clip, what changed, who changed it, any measurable value (join silence, hold duration, caption position, audio level), and my exact feedback words.
- Also capture approved wins worth repeating, not only mistakes.

3. Separate one-offs from permanent rules:
- Keep single-video choices in the project record only.
- Promote standing preferences, repeated fixes, and technical safeguards into Bike Method rules (Date, Observed Failure or Win, Viewer Impact, Permanent Rule, Verification Check, Exceptions).
- Scope each rule to the right format (short-form vs long-form) and style.

4. Update the actual editing skills and rules cleanly:
- Before appending any new line, check existing skills and rules.md for outdated or conflicting instructions and edit or remove them first.
- Keep rules short and testable (zero vague taste adjectives).
- Update our Taste Library (if used) and keep the Pre-Edit Checklist at 15 lines or fewer.

5. Verify transfer and report back concisely:
- Test major rule changes on one failing case and one case where the rule should not apply (or state what could not be tested).
- Report: top lessons with real numbers, exact files changed, the updated pre-edit checklist, notes intentionally kept as one-offs, and keep these states strictly separate: instructions updated, checks passed, and improvement yet to be proven on the next real video.
```

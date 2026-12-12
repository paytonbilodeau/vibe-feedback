# Video Editing Review Principles (Long-Form and Short-Form)

Generalizable, production-tested review criteria for auditing AI-edited videos, catching recurring failure modes before delivery, and tightening AI video editing skills over time.

## 1. Staged Review Order (Do Not Stack Everything on Pass 1)

1. **Source check and sync:** verify camera/mic sync at the start, middle, and end. Keep raw source files untouched and work on versioned copies.
2. **Dialogue cut and light color first:** lock the story, take selection, fine pacing, and basic exposure/white-balance correction BEFORE building motion graphics, captions, or heavy effects.
3. **Single audio mastering pass at cut lock:** run dialogue cleanup/leveling once on the locked clean cut. Feed that processed clean master into motion graphics, final export, and short-form derivatives so voice audio is never double-processed.
4. **Graphics, captions, and sound design on locked timing:** build overlays from the locked edit's real word timestamps. If cuts change later, refresh dependent captions, graphics, masks, and SFX.
5. **Final inspection before handoff:** check every changed seam, safe zone, and full export telemetry separately from claiming a complete human watch/listen.

---

## 2. Story, Hook, and Viewer Clarity

- **Protect the hook before cutting takes:** identify the opening hook, tension, and promised payoff first. Never discard the creator's hook as "generic intro" just because a later line announces the steps.
- **Align all three hook channels and mute-test variations:** spoken opener, frame-1 visual (must communicate the topic on mute), and any opening text hook should promise the exact same thing. When testing multiple hook variations, watch them on mute first so visual pull carries without audio.
- **Run the audio-only clarity gate:** listen to (or read) the spoken track without looking at planned motion graphics. Flag the first ambiguous pronoun, unexplained jargon, or missing setup. Define unfamiliar tools, names, or concepts in plain words at or before first use. Graphics clarify a clear line; they never rescue a confusing script.
- **Connect beats by cause and consequence:** each section or beat should answer the live question raised by the previous beat ("but" / "therefore", not "and then"). Cut repeated teasers that stall the actual payoff.
- **Keep the spoken line fixed when judging visuals:** ask what a graphic, B-roll clip, or cutaway actually clarifies for the exact sentence being spoken. If it only decorates the screen without aiding understanding, cut it or return to the speaker.
- **Real proof beats polished fluff:** evidence beats require real artifacts (authentic screen captures, genuine screenshots, official logos, real numbers). Never invent percentages, scores, charts, or fake UI states to fill a card. When reusing older footage with outdated facts (model versions, prices, dates), update the fact visibly on screen instead of letting a stale claim slide.
- **End cleanly when the payoff lands:** do not pad an ending to hit an arbitrary runtime. In talking-head long-form, let the final clip settle about `0.25s-0.30s` past the final waveform tail so the speaker's mouth closes naturally instead of freezing mid-syllable.

---

## 3. Fine Cuts, Joins, and Speech Rhythm

- **Never trust a transcript alone for cut edges:** speech recognizers stretch word boxes into silence, miss clipped word endings (`s`, `f`, `t`), and normalize away stutters or short restarts. Measure cut edges on sustained audio energy relative to each clip's actual room tone.
- **Inspect both sides of every join together:** residual quiet at the end of clip A adds to residual quiet at the start of clip B. A combined pause around `0.14s+` already reads as an awkward hold in tight talking-head edits; tighten to real waveform edges while keeping natural articulation and deliberate emphasis pauses.
- **Check inside retained clips, not only between them:** coarse silence removal misses intra-sentence hesitations, repeated 1-3 word false starts, throat clears, lip smacks, and incidental keyboard or mouse clicks.
- **Audit short retained islands:** any clip sliver shorter than ~`0.5s` (or under ~`8` frames from scene-switch splitting) is a high-probability flub or transient click. Inspect before keeping; never leave an accidental click as its own clip, and never delete short pieces blindly without checking if a real word sits inside.
- **Handle breaths by format:**
  - *Short-form:* remove audible breaths between phrases unless intentionally kept for comedic timing or demonstration.
  - *Long-form:* remove distracting inhales to keep pace brisk while letting natural breaths stay where they help delivery feel human.
- **Protect intentional silence and real demos, cut idle waits:** protect played media clips, deliberate dramatic pauses, and reading time needed to see an action and its result. Do NOT exempt an entire screen-recording section just because part of it matters; trim idle loading spinners, hunting for tabs, and repetitive setup clutter.
- **Verify single-pass sync:** apply cut changes to the cut list and render in one single-pass timeline/FFmpeg graph so picture and audio never drift apart.

---

## 4. Motion Graphics, Pacing, and Visual Variety

- **Arrive on the cue and hold still while reading:** introduce diagrams, lists, and stat cards on the exact spoken word that introduces the idea, not three seconds early and not after the speaker moves on. Keep reading states completely still (no idle floating or jitter while the viewer reads a number or sentence).
- **Retire stale boards:** once a graphic finishes explaining its point, reveal the next visual step or cut back to the speaker. Leaving a completed diagram on screen while narration shifts to a personal judgment or consequence kills visual momentum.
- **Accumulate fast lists instead of swapping too quickly:** when the speaker lists items rapidly, build them on screen in sequence rather than flashing and erasing each item before the viewer finishes reading.
- **Use transitions as punctuation, not wallpaper:** heavy full-frame wipes or flash transitions belong on major structural shifts (about one per minute at most, never on back-to-back layout switches). Direct cuts, clean pushes, and purposeful camera moves carry the rest.
- **Vary visual grammar inside one brand style:** lay out key frames from a video (or a batch of shorts) side by side with the words removed. If every beat uses the exact same card-under-title template, redesign repeated beats to rotate mechanisms (diagrams, real screen captures, comparisons, progress rails, physical analogies) while keeping brand colors and typography consistent.
- **Eliminate flash frames and template leftovers:** inspect contiguous frames (`+/-0.5s`) at native frame rate around every butt cut and transition to catch 1-frame leaks or alpha dips where the speaker flashes through. When duplicating a motion template, audit every inherited field (title spelling, numbers, logos, colors, outgoing state) so old copy never leaks into a new scene.
- **Keep geometry clean:** arrows and callouts must earn their target by pointing at the exact proof being discussed. Connector lines must never cross cards, icons, or labels.
- **When an edit drifts, add rules, not effects:** stacking extra glow, grain, cutouts, or frantic motion makes AI edits feel noisy. Correct messy drafts with hard negative constraints (natural skin, steady framing, one moving element at a time, captions never colliding with covers or assets) and inspect a multi-frame contact sheet of stills before rendering the full timeline.
- **Read the receipts, not just the render:** require the AI editor to return numeric pass checks (cuts inside pauses, zero safe-zone collisions, target loudness), a list of unrequested choices it made without asking, and preview stills or short clips of only the changed beats before a full re-render.
- **Avoid mechanical zooms:** punch-ins (`1.08x-1.15x`) should follow natural phrase boundaries and emphasis points, never fire mid-word or on a rigid timer.

---

## 5. Safe Zones and Screen-Demo Readability

### 9:16 Vertical (Instagram Reels, TikTok, YouTube Shorts)
- Keep all critical text, captions, and graphic ink clear of the three platform obstruction zones:
  - **Top ~14%:** status bar and feed tabs (`Reels / Friends`, `For You / Following`, top icons).
  - **Bottom ~22%:** creator handle, caption block, audio bar, and CTA overlays.
  - **Right ~14%:** like, comment, share, and profile action rail (with at least `~6%` margin on the left edge so centered layouts stay balanced).
- **Video may bleed; readable text and graphics may not.** Full-frame backgrounds and talking heads can extend behind platform controls. Treat the safe zone as a balanced framing guide centered horizontally, not a cramped box that shifts everything awkwardly off-center.
- **Separate graphic and caption lanes:** reserve distinct vertical zones for main visuals and spoken captions so they never collide with each other or cover the speaker's eyes and mouth.
- **Retire blocking hooks:** an opening text hook should orient the viewer, then move or exit cleanly once a screen demonstration starts so it never covers buttons or UI results.
- **Make screen demos readable on a phone:** prefer a full-width readable demo stacked over a clean presenter panel (or an intentional close crop showing both the control clicked and the resulting output) rather than a tiny floating window surrounded by wallpaper. Never stretch an interface to fill width.

### 16:9 Widescreen (YouTube)
- Keep titles, lower thirds, and essential callouts inside the `90%` title-safe frame (`5%` action safe).
- Keep bottom-right corners clear of YouTube duration badges, watermarks, and player controls during key reveals.

---

## 6. Audio, Color, and Packaging Verification

- **Match source frame rate end to end:** probe the source file's exact frame rate (for example `30` or `29.97` fps) and match timeline, motion graphics, and final export to it. Never blindly convert `30` to `24` or `60`.
- **Clean mono dialogue:** deliver ordinary talking-head speech as centered mono (`48 kHz`) so headphone viewers never hear dialogue in one ear. Keep true stereo only for music, stereo SFX, or deliberate stereo media.
- **Separate audio problems before fixing:** volume level, background noise, room echo, and edit clicks are different defects. Raising gain never fixes room echo; add `10ms-20ms` crossfades at edit joins for clicks/pops; duck music smoothly under speech so dialogue stays effortless to hear.
- **Derive SFX directly from visual timing:** tie every sound effect timestamp to the actual animation keyframe or cut frame, and remove orphaned SFX whenever a visual beat is deleted or shortened.
- **Correct before grading:** fix exposure, white balance, and natural skin tones first, then apply any creative look. Match color across camera setups, and avoid tinting authentic screen recordings when grading mixed camera + screen shots.
- **Truthful, high-clarity packaging (thumbnails and covers):**
  - Hard floor: zero outright lies (no fake metrics, fabricated screenshots, misleading quotes, or distorted brand logos).
  - Select sharp, flattering real frames from the exact video (check eyes, relaxed brow, natural mouth shape; reject blinks, blur, and mid-word awkward mouths).
  - Keep the presenter prominent rather than shrinking them to fit extra graphics; build typography and proof objects around them.
  - Inspect at phone thumbnail width (`~240px-270px`): verify contrast, exact spelling, visual hierarchy, and clean title-to-thumbnail complementarity.

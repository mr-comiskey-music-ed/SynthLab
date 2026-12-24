# SynthLab

## Purpose
A subtractive synthesis lab. Students learn how oscillators, filters,
envelopes and LFOs shape a sound, then use that to design sounds on
purpose. Drills are the means; the goal is students expressing
themselves with sound.

## Hard rules
- Never store student data of any kind. No backend, no analytics.
  The student's name lives only inside their submission code.
- Students show work with a base64 code pasted into Google Classroom
  (`src/utils/submissionCodec.ts`).
- The only thing kept in the browser is an autosave of the student's
  own work (localStorage key `synthlab:v1:autosave`,
  `src/utils/autosave.ts`): finished tasks, saved sounds, clues and reveals used, the assignment link's task list, and Learn and
  synth-guide progress, never the student's name. It is never sent anywhere. No
  cookies, no other storage. The submission code is still what students
  hand in. On load, a "Restore your last session?" dialog says what was
  saved (tasks, Learn steps, saved sound names) and offers Restore (the
  default, focused) or Start Fresh (work saved from an assignment gets
  three choices, see Structure); autosave stays off until they answer.
  Start Fresh keeps the old save until new work replaces it, with an
  Undo bar until then.
- Must run well on Chromebooks and stay lightweight.
- Live at synthlab.mrcomiskey.com via Vercel (deploys from `main`).
  Work on a branch and don't push to main unless I say so.

## Tech
- Vite + React 19 + TypeScript, Tailwind 4, Tone.js for audio
  (`src/audio/synthEngine.ts`). The engine builds its voices on the
  first sound (first click or key), not on page load.
- `npm run dev` (port 3000), `npm run build`, `npm run lint` (tsc only).
- `npm test` checks codes, grading, autosave, and the activities (`tests/`,
  no extra packages). `npm run build` runs it first, so a failing test
  keeps the new version from going live. Old codes in
  `tests/fixtures/old-codes.json` must always open; never edit them. If a
  grading rule changes on purpose, update the expected numbers too. Add
  a test with every new grading rule, code field, or activity.
- Learn and the synth guides share `LessonParts.tsx` (Try it box, mission
  strip, step chips, Back / Reset / Next). Change it once, not per screen.
- Content lives in `src/utils/`: `learnSteps.ts`, `presets.ts`
  (Playground presets, Patch Master, Synth Doctor, Ear Training),
  `briefs.ts`, `myPresets.ts`, `adventures.ts`, `soundtrap.ts`
  and `retroSynth.ts` (the synth guides, sharing `guides.ts`); `taskCatalog.ts` maps task IDs to challenges for
  grading.

## Structure
Learn, then five challenges in this order: 1. A/B Ear Training,
2. Synth Doctor, 3. My Presets, 4. Sound Design, 5. Patch Master.
(In code, Patch Master is still called "Patch Matcher".)
- By default every task counts. Teacher Tools' optional
  "Assignment Link" builder (`AssignmentLinkBuilder.tsx`) makes a link
  with `?assignment=<name>&tasks=<ids>` so students are graded only on
  the picked tasks. The link carries the task list; nothing is stored.
  A "Learn (all steps) as the first step" box adds `&learn=1` (Dec 2026): the link opens on Learn,
  the step bar starts with a Learn chip (n/9), Turn In shows "Not finished yet!" until all Learn
  steps are done, and the code carries `xl: 1` (shown as "Learn · assigned" in batch and the CSV).
  A link with tasks but no name still assigns its tasks (it used to be ignored).
- Patch Master gets its own separate grade, graded on effort (rule 2, Dec 2026; `patchMasterPoints` in
  `taskCatalog.ts`): 50 points for a real try, plus up to 50 for how far the student got from that patch's
  starting score to an 80% match (`PATCH_MASTER_FULL_MATCH`, the one number to tune). Codes carry `g: 2`; codes
  without it are graded by the old rule (50 + 50 x best/85), so work already turned in keeps its grade.
- Patch Master has two submissions (Miles' call, Dec 2026; same idea and words as 3D Mix Lab): "Check my match"
  gives a score and up to 3 things to listen for (`firstCheckTips`: names the control, never a value or a
  direction), then "Final submission" (asks "Ready?") locks the patch. Points gained or lost after the check count
  at 75% (`KEEP_WORKING_SHARE`, `patchTaskPoints`). A check that is already a match (80%+) is full points, so it
  locks right away. The part-by-part bars and "See the answer" come only after it's locked. A submission counts
  only once 2 settings have really changed (`PATCH_MIN_CHANGES`), and a final only if the sound differs from the
  check. A patch counts as done when it's locked; one that only has its check still counts in the grade, and Turn
  In says "not final yet". The check's tips are in the autosave (`tips`), never in codes. Codes store `[final match, 2, match at the check]`. Work from before this rule keeps
  its best score, and 2+ old tries count as locked.
- Patch Master's yellow Hint button gives 2 clues per patch (`HINTS_PER_PATCH`; Miles' call, Dec 2026, it was 4),
  each about the setting costing the most points at that moment.
- On an assignment link, tasks that weren't picked are faded or tagged "extra, not graded" (`ExtraTag.tsx`),
  and a quest counts as finished when its assigned tasks are done. The assignment (name and task list) is part
  of the autosave, so reopening without the link still grades the right tasks. Then the restore dialog asks: Continue "<name>"
  (default), Use the whole site (keeps the work, drops the assignment), or Start Fresh. A new link always wins
  over the remembered one, and gets the plain Restore / Start Fresh dialog. Turn In also has a "Not doing that
  assignment? Count every task" button.
- Clues opened and answers revealed are remembered across tabs, reloads and codes (`helpUsed.ts`; codec keys
  `c` and `q`). Patch Master answers can only be revealed once the patch is locked.
- Synth Doctor (`doctorCheck.ts`) accepts any setting change that truly fixes the complaint, not just the
  listed one, and says so ("That works!"). A patch that makes no sound is never a fix.
- Sound Design briefs start from `LEARN_BASE` (EG Amount 0), so dark sounds are possible. The brief
  `br-thunder` is Swirling Wind (it was Distant Thunder; ids never change).
- Adventure steps set their own starting sound (`start` in `adventures.ts`), so no step is already done.
- Finishing a quest scrolls its "what's next" banner into view. It points to the next quest that still has work,
  and to Turn In once everything counted is done.
- Unfinished work stays put: each My Presets slot, brief and patch keeps its own draft when students change
  tabs (`questSession.ts`, memory only). Two open tabs merge their saves instead of overwriting each other.
- Synth Doctor clues cost 5 points each (`DOCTOR_CLUE_COST`).
- Test-phrase buttons everywhere: a "Test phrase" tag, then
  "Play: <phrase name>" with a Loop toggle beside it
  (`PhraseButtons.tsx`).
- Challenges start from a blank patch where it makes sense.
- "Close" feedback (`src/utils/nearMiss.ts`): Synth Doctor shows an amber
  "So close!" when the fix control has covered 85%+ of the way from the
  broken value to the fix (`CLOSE_SHARE`; Cutoff is measured in octaves,
  Octave counts one step away). Patch Master says "So close!" at 70-79
  (a match is 80+) and how many points are left; the check's listening
  tips say where to look. Learn missions do not have this yet.
- Checkmarks come from the app's `completedTasks`, not from the
  Challenges screen's own state, so they survive switching tabs and
  restoring a code: each quest tab shows a check (all done) or n/m, the
  Doctor and Patch Master pickers ("Ticket 3 of 10" with prev/next and a
  small grid, `TicketNav.tsx`) show checks, and Ear Training answers are
  rebuilt from the saved score (100 = picked the right tone). Ear
  Training's header reads "Score n · Question n of 10".
- The synth and keyboard are tucked away on Ear Training and Turn In
  (they don't use them), behind a "Show synth" button.
- Synth Doctor's "Not fixed yet" / "So close!" clears as soon as a
  setting changes or a clue opens.
- Learn has 9 steps with labeled step buttons. Once finished, it is
  freely navigable and ends with "Review steps" and "Go to Challenges".
  The card shows only the current step (fits its height) and never
  changes height within a step, so the synth below doesn't move: all
  status messages share one reserved spot beside Listen. When the
  header reaches the top of the "Try it" box, it pops out (an amber outline flies
  across, `useMissionStrip.ts`) into a mission strip pinned under the
  header (current mission, n of m, Listen, Next Step when done, "Lesson"
  to scroll back); the box stays in place, dimmed and dashed. "Find it on the synth" scrolls to the glowing section;
  changing steps scrolls the lesson's top back into view. Locked step
  chips show a lock (not faded). A quiet "Skip this step" moves on but
  leaves the step not done (the finish screen lists skipped steps). The
  message beside Listen says "✓ Set. Now press Listen" when the settings
  are right, or that a later mission's setting is on instead. The
  envelope steps open the synth's matching tab (Amp EG or Filter EG) by
  themselves, and use the synth's own envelope graph (no copy in the card). Step 1's
  wave chart is a plain legend, not buttons.
- Learn and guide missions tick when a note is heard with the right
  settings: a note starts, or the setting gets there while a note is
  held (`useMissionTick` in `LessonParts.tsx`). Never in silence, one at a time and in order. A mission whose
  setting is already at the target by default is too easy: set the
  step's `start` so students have to move it.
- Synth guides: optional, ungraded extras that map SynthLab onto the
  DAW synths students use, deliberately kept out of the main path. One
  shared screen (`ModeGuide.tsx`) runs each guide from a `GuideDef`
  (`SoundtrapGuide.tsx`, `RetroGuide.tsx`). Reached from a small "For
  later" line on Learn's finish screen (and step-bar chips once Learn is
  done), or a `?guide=soundtrap` / `?guide=retro` link (copyable in the
  Assignment Link builder). Each has 7 steps with Learn-style missions
  on a playable copy of the synth's panel (same steady-height card,
  message spot and pop-out mission strip as Learn), then 5 "Settings to try"
  shown as small read-only panels. The Challenges stay the clear next
  step. Progress shows on Turn In (once a step is done), batch
  grading and CSV, and travels in the code (`s`, `r`). The panels' extra
  hardware is `EngineExtras` in `synthEngine.ts`, off outside the
  guides; leaving a guide restores the student's previous patch.
  - Soundtrap (app mode `soundtrap`, `SoundtrapView.tsx`): Juno-106
    style; HPF, Sub-Osc, Chorus, LFO delay, per-section LFO amounts.
  - Logic Retro Synth (app mode `retro`, `RetroView.tsx`): ANALOG
    engine only. Shape 1 sweeps Noise, Saw, Square, then a narrowing
    pulse; Shape 2 the same from Triangle. Two separate LFOs (LFO:
    cutoff and Shape Modulation; VIBRATO: pitch), each with its own
    wave, Rate, Sync and depth slider. Sine Level is added after the
    filter (not a sub). LP 24dB / LP 12dB / HP 12dB, Flanger or Chorus.
    Shows Logic's units (Cutoff, Res, Sustain as 0-1; Mix reads 1.00 at
    Osc 1, 0.00 at Osc 2, shown in place of the "Mix" title while
    dragging). Envelope and filter dots drag like Logic's. Glide is
    polyphonic (`polyGlide`); its Mode menu is left out. Vel sliders are
    shown but inert. The guide skips Sine Level (knob only).
- Voices: Poly (chords) or Mono with Glide.
- Sound Design briefs: 4 Music and 4 Sound FX requests, each with two
  click-to-reveal hint layers (broad, then specific).
- My Presets: 2 Adventures (guided from-scratch builds by sound type),
  2 Remixes (3+ significant changes, see `significance.ts`), 1 Original.

## Grading
- The last tab is **Turn In** (was "Grade Report"; same pattern across all the labs, Dec 2026). Page: "Turn in
  your work", the quest boxes, **Your Name** (placeholder "First name and last initial"), **Get My Code**, then
  the code with Copy Code. Teacher Tools at the bottom in this order: Grade a Class, Assignment Link, Bring in a
  student's code.
- Assignment step bar (`AssignmentBar.tsx`): only when an assignment link picks tasks from 2+ quests. One slim
  row under the header: a chip per assigned quest (n/m, ticked when done), then Turn In; "Next" goes to the
  next unfinished assigned quest (pulses once the current one is done), then Turn In. A link opens on its
  first assigned quest; unassigned quest tabs are faded. Coming back to Challenges reopens the last quest.
- Unfinished work never counts against a grade (Miles' call, Dec 2026). Everywhere shows how much is done
  ("3/10"), then the % on that work (— if nothing is). Ear Training is 25 for answering plus 75 for hearing it
  right (`EAR_FLOOR`, `earPoints`; 6 of 10 right is 70%; codes still carry 0 or 100, so older codes regrade the same way), one answer per question.
- Turn In keeps the name and code across tabs (`useKept`, memory only, never stored).
- When earlier work is restored (browser save or code), each task keeps its best score, Ear Training included
  (Miles' call, Dec 2026; `mergeTasks` in `autosave.ts`).
- Batch paste (`batchGrading.ts`) reads codes inside links, brackets, quotes, bold, or wrapped over lines, and
  names the student next to a code that was cut off.
- Batch flags (teacher only, ⚑ in the class list, the review bar and a CSV "Flags" column): the same exact code
  pasted more than once (names it was next to), edited or damaged (decodes but fails its check;
  `decodeSubmissionForGrading`, strict `decodeSubmission` unchanged), brought in from another name's code
  (`o`), more than one code with one name, and the same saved sounds + scores under two names.
- The student's Turn In page opens with "What you made" (saved sounds as
  play buttons, tasks finished), then one row of boxes (Learn, Ear
  Training, Synth Doctor, My Presets, Sound Design) with Patch Master
  set apart as "Separate grade · effort". No overall "n/43" count. The
  save note matches the browser's save status (a loss warning only if
  autosave is failing).
- Teacher side is batch only: one paste box for a whole class (can be
  a pasted Classroom page). It and the Assignment Link builder (shown
  inline, no pop-up) sit behind a closed "Teacher Tools" button at the
  bottom of the Turn In tab (opens by itself if codes are already
  pasted or a shared code fails). One compact line per student, with the
  same per-quest boxes as the student report. Ear Training and Synth
  Doctor are shown separately, not as a "Main Grade". No
  individual-code check. Sound Design choices show in an expandable
  list per brief.
- Progress recovery: browser autosave with a restore prompt (see Hard
  rules), a "Bring in a student's code" box that lives ONLY inside Teacher
  Tools (Miles' call, Dec 2026: a student-facing restore box invites
  copying; the teacher pastes the last code for a different computer or
  cleared browser), a leave-page warning that now
  fires only if the browser can't autosave and the work isn't in a code
  yet, and a reminder to make a code to turn in. Batch grading flags
  codes restored from another student's name.

## Design
- Typefaces: Barlow and Barlow Semi Condensed only. Keep the count low.
- Text size: 11px minimum everywhere, 12px for instructions. On the
  synth panels, labels use tight letter-spacing (`tracking-[0.02em]`)
  so 11px still fits beside the knobs.
- Phones: the header scrolls away below `md` (sticky only on wider
  screens) and the tabs scroll sideways, so the page is never wider
  than the screen.
- Header title is "SynthLab" in mixed case with the S and L set larger,
  "ynth" tucked toward the S and "ab" tight against the L's foot, and a
  thin four-color bar above and below (amber, red, green, blue: the
  Modern Synth's oscillator, filter, envelope and LFO colors;
  `SectionBar` in `App.tsx`). The browser tab title and manifest say "SynthLab" too.
- Logo: silver panel, thin walnut side cheeks, and an ADSR envelope
  drawn in the four section colors (Attack amber, Decay red, Sustain
  green, Release blue) with a black dot on the peak. Used as tab icon
  and header icon. Artwork lives in `SynthLabLogo.tsx` and
  `public/favicon.svg`; the PNG/ICO icons in `public/` are rendered from
  the SVG (bump `?v=` in `index.html` when they change).
- Two synth looks: Vintage Synth and Modern Synth (`studio-retro` and
  `hardware-bench` in code). The LFO knob is labeled "Depth" on both
  (Modern Synth used to say "Int"). The Filter EG knob
  is labeled "EG Amount" on both; it has a subtle green ring always and
  a strong pulsing ring on the Learn Filter envelope step.
- LFO rate stays in Hz.
- The Filter response display draws the student's own knobs, never the engine's current sound: while a
  target or an Ear Training tone plays, that would give away the answer.
- No master volume knob on the main synth (it made the panel much
  taller for no teaching reason; the limiter and the Chromebook's own
  keys cover volume). The section is "LFO & Voices". The main synth's
  `masterVolume` stays at the default 0.75: `mainVolume()` in `App.tsx`
  pins it whenever a patch, preset, code or saved sound loads, so an old
  code can't leave it silent. The guides set their own volume from their
  panels (`loadGuideParams`, not pinned). The Vintage envelope graph is
  120px tall.
- Color: the four section colors (amber, red, green, blue) belong to the
  synth sections only. The chrome around the synth is neutral: active
  tabs are silver (`bg-slate-200 text-slate-950`), main action buttons
  off-white (`bg-slate-100 hover:bg-white text-slate-950`), panels
  `bg-[#0f141c] border-white/15`, no glow shadows. Headings, small
  kicker labels and accent icons keep color (quest kickers in their
  quest's color, Learn captions and mission markers amber, Turn In
  and Teacher Tools labels amber). Learn's flow strip
  lights each part in its section's color (amp in silver). Status colors
  stay: green done/success, red error, amber "So close!"/warnings, yellow
  hints. My Presets keeps violet and Sound Design fuchsia accents inside
  their quests. Turn In and batch boxes are neutral, with only the
  small label in the quest's color. The guide flow strips light parts in
  section colors like Learn's.
- The Filter response display's dot drags on both looks, like the
  Retro Synth guide's: sideways for Cutoff, up and down for Resonance
  (`FilterVisualizer.tsx`; it sits on the curve at the cutoff). Shared
  mouse/touch drag helper is `dragUtils.ts`. Learn's Resonance step
  points students to it. Mouse and touch only; the Cutoff and Resonance
  knobs beside it give keyboard access.
- Keyboard and screen readers: every knob and slider (main synth and
  both guide panels) is focusable with `role="slider"`; arrows nudge
  (Shift = fine), Page Up/Down jump, Home/End go to the limits
  (`sliderKeys` in `dragUtils.ts`). They still look and drag like knobs.
  One global focus ring in `index.css`. The guides' read-only "Settings
  to try" panels are `inert`.
- Each synth section title has a small "?" (`SectionHelp.tsx`): a
  one-line reminder of the section plus short definitions (VCO, VCF, Q,
  2-Pole/4-Pole, Key Track, EG, LFO). Kept brief on purpose; Learn
  doesn't repeat them. Ear Training explanations start with what to
  listen for.
- The app opens on the Modern Synth. If a student switches to Vintage
  with the header button, it stays that way across Learn, Playground
  and Challenges.
- Speed (Dec 2026): displays only run while something sounds, at about 30 frames a second (`FRAME_MS`), and
  rest when it's quiet. No blurred canvas shadows. Knobs and piano keys are memoized so only the one that
  changes redraws. React and Tone are separate files, so an update re-downloads only SynthLab's own code.
  Don't unplug the shared noise source from idle voices to save work: it silenced the Hi-Hat.
- After any change to `synthEngine.ts`, compare the sound before and after: render every preset, ticket and
  target through both versions and compare the samples. Looking at the code isn't enough.
- Computer keys play notes (`Keyboard.tsx`): letting go stops the note that key started, even if the octave has
  changed; losing window focus stops held notes; Ctrl/Cmd/Alt shortcuts never play. The arpeggiator turns off
  when students leave the Playground, since its switch is only there.
- Touch screens must clearly separate swipe-to-scroll from
  touch-and-drag on knobs. A touch that starts on a knob dial or slider
  track turns it and never scrolls (`touch-none` on just those parts);
  a swipe that starts anywhere else, including a knob's label or
  readout, scrolls the page.

## Open items (check the repo first)
- Better Playground presets (13 now, in `INITIAL_PRESETS`). The
  Playground has no theme button of its own (the header's is the one);
  the arpeggiator shows tempo, rate and direction only while on.
- The design review (`docs/design-review.md`) is finished.

## Working style
Start from the teaching goal, then shape features around it. Suggest
ideas and angles before building. Ask before big changes.

# Design review: what's left

From the design critique on 2026-12-15 (score 25/40). Already done and
removed from this list: the Learn mission strip and step-sized card
(F1, F2), Teacher Tools behind a button (F9), and the neutral chrome
(F10, except the two leftovers at the end).

Priority: P1 = fix soon, P2 = next pass, P3 = polish.

## P1

- **F3 Knobs and sliders can't be used from the keyboard or a screen
  reader** (`Knob.tsx`, `Slider.tsx`). A keyboard-only student is stuck
  at Learn step 2. Fix: knobs stay knobs on screen, but get focus, arrow
  keys (Shift for fine steps, Home/End for the limits) and spoken
  name and value. Also fix the line in CLAUDE.md that says the knobs
  give keyboard access for the filter dot; they don't yet.
- **F5 The Grade Report's save warning is wrong** (`ModeTeacher.tsx`,
  "Your progress is only saved in your code"). It shows even while the
  header says "Saved". Fix: say "Saved in this browser. Still make a
  code to turn in", and show the loss warning only when autosave failed.
- **F6 Start Fresh deletes saved work in one click** (`AutosaveUI.tsx`
  restore prompt, `handleStartFresh` in `App.tsx`). No confirm, no undo.
  Fix: keep the old save until the first new save with an Undo, and make
  Restore the default button.

## P2

- **F4 No visible focus ring** anywhere (none in `index.css`). Fix: one
  clear focus outline for every button and control.
- **F7 The restore prompt shows only a date.** On shared Chromebooks a
  student can't tell whether it's their work. Fix: describe the work
  ("3 tasks done, Learn 9/9, saved sound 'Midnight Wobble'") and add
  "Not yours? Start fresh."
- **F8 The full synth and keyboard show under Ear Training and the
  Grade Report.** On Ear Training the keyboard plays the student's patch,
  not tone A or B. Fix: hide the synth there, or put it behind
  "Show synth".
- **F11 Too much tiny text** (about 79 labels at 10px, 20 at 9px, 5 at
  8px). Fix: 11px minimum for panel labels and readouts, 12px+ for
  anything that gives an instruction.
- **F12 Hard-to-read Learn roadmap.** Locked step chips are dimmed to
  about 2:1 contrast and upcoming missions are dim grey. Fix: readable
  grey with a small lock icon instead of fading.
- **F13 No way to skip a Learn step the first time through.** A student
  whose audio is broken is stuck. Fix: a quiet "Skip this step" that
  leaves the step not done, so grading stays honest.
- **F14 A mission can silently fail to tick.** Switching Square then
  Triangle before listening leaves mission 1 unticked, with only the
  generic hint. Fix: say what's needed in the mission row itself
  ("Square ✓, now press Listen").
- **F15 Jargon is never explained:** VCF, 2-P/4-P, Key Track, EG,
  "(Q)", "squelch". Fix: a short definition on hover or long press, and
  Ear Training explanations in "Listen for" language.
- **F17 Ten ticket buttons** in the Synth Doctor and Patch Master
  headers, next to about five actions. Fix: "Ticket 1 of 10" with
  previous/next, plus a small picker that shows the checks.
- **F19 Ear Training shows two counts that disagree** ("0 / 1" in the
  header, "1/10" on the tab). Fix: "Score 0 · Question 2 of 10".
- **F21 Grade Report summary.** The 7 boxes wrap 6 + 1, leaving Patch
  Master alone, and "TASKS DONE 0/43" feels endless. Fix: one row, or
  Patch Master set apart as its own grade; show what each quest needs.
- **F22 The page is wider than a phone** (409px on a 390px screen; the
  Grade Report tab is cut off; the sticky header is about 165px tall).
  Fix: let the nav scroll sideways and drop the sticky header on small
  screens.
- **F25 The restore prompt isn't a proper dialog** for keyboard and
  screen-reader users (no starting focus, no label, focus can wander
  out). Fix: focus Restore on open and keep focus inside.
- **F26 The session ends on a form.** The last stop is the Grade Report
  with warnings. Fix: open it with "What you made today" (saved sounds
  you can play, quests done), then the name field and Generate My Code.
- **F28 No help once a student leaves Learn.** Fix: a small "?" on each
  synth section title that opens that section's Learn explanation.
- **F30 Low contrast in the guide panels.** Some dimmed labels and
  slider text in the Soundtrap and Retro panels are 1.7-3.3:1. Fix: raise
  inactive labels to at least 3:1.

## P3

- **F16 The Learn wave chart looks like buttons**, so the text has to
  say "a chart to read, not buttons". Fix: show it as a plain legend, or
  make the tiles real buttons that set VCO 1's wave.
- **F18 Playground toolbar:** "Theme: Modern Synth" duplicates the
  header button, and the arpeggiator row is always open. Fix: remove the
  duplicate; collapse the arp behind its on/off switch.
- **F20 Synth Doctor's "Not fixed yet" stays up** after the student
  turns knobs or opens a clue. Fix: clear it when anything changes.
- **F23 "Click to Enable" audio label isn't a real button.** Fix: make
  it a button that starts audio.
- **F24 The Modern Synth's two panel screws** (top right) look like
  window minimize/close buttons. Fix: move them to the corners or draw
  them clearly as screws.
- **F27 Soundtrap guide:** about 400px of empty space in the mission box,
  and the practice panel starts off-screen. Fix: give the guides the
  same mission strip and step-sized card as Learn.
- **F29 Heading levels skip** (the page title is followed by third-level
  headings), which matters for screen readers.
- **F31 About 200 "AudioContext was not allowed to start" warnings on
  every page load.** Check that nothing in the sound engine is created
  over and over before the first click.

## Color leftovers

- **Grade Report boxes** still use one color per quest, so Synth Doctor
  is green and Patch Master amber (section colors with other meanings).
  They're shared with batch grading (`QuestBoxes.tsx`,
  `BatchGradeModal.tsx`).
- **Guide flow strips** (Soundtrap and Retro Synth) still light every
  part amber instead of each part's section color, as Learn's now does.

# Design review: what's left

From the design critique on 2026-12-15 (score 25/40). Every finding
except one has been done (F1-F31, December 2026); see CLAUDE.md for how
each one now works.

## Open

- **F11 Synth-panel text size.** Text outside the synth panels is now
  11px minimum (12px for instructions). The panels' own knob labels
  and readouts (`Knob.tsx`, `Slider.tsx`, `ToggleSwitch.tsx`,
  `MinilogueView.tsx`, `StudioRetroView.tsx`, `Keyboard.tsx`, the guide
  panels) are still 9-10px, because raising them competes with the
  knobs for space. Options shown to Mr. Comiskey on 2026-12-16:
  - A. Leave as is.
  - B. 11px everywhere: on the Modern Synth, Key Track drops to its own
    row (the panel grows about 25px); on the Vintage Synth, the filter
    labels touch and the LFO Target switch spills past the panel edge.
  - C. 11px with tighter letter-spacing on panel labels: everything
    stays on its row on the Modern Synth; on the Vintage Synth, the LFO
    "Target:" label needs stacking above its switch, as on the Modern.
  Recommended: C. Waiting on a decision.

import { LEARN_STEPS } from './learnSteps';

/**
 * Progress through the Learn walkthrough. It lives for this visit only (nothing is stored) and
 * survives switching tabs. The Grade Report reads it to show whether the student did Learn.
 */
export const learnProgress = {
  step: 0,
  started: false,
  /** Missions finished, per step. */
  done: LEARN_STEPS.map(() => 0),
  finished: false,
  /** Steps the student skipped (still not done, so grading stays honest). */
  skipped: LEARN_STEPS.map(() => false),
};

export interface LearnSummary {
  /** Steps with every mission finished. */
  done: number;
  total: number;
  /** Which steps are done, one bit per step (so a restored code marks the right ones when some were skipped). */
  steps?: number;
}

/** How many Learn steps are fully finished right now. */
export function learnSummary(): LearnSummary {
  return {
    done: LEARN_STEPS.filter((s, i) => (learnProgress.done[i] ?? 0) >= s.missions.length).length,
    total: LEARN_STEPS.length,
    steps: LEARN_STEPS.reduce((bits, s, i) => bits | ((learnProgress.done[i] ?? 0) >= s.missions.length ? 1 << i : 0), 0),
  };
}

/**
 * Put finished steps back from a code. `bits` says which ones; codes made before that was recorded only say how
 * many, so those count from the start. Never takes progress away.
 */
export function restoreLearnSteps(steps: number, bits?: number): void {
  if (bits) {
    restoreLearnDone(LEARN_STEPS.map((s, i) => (bits & (1 << i) ? s.missions.length : 0)));
    return;
  }
  const n = Math.max(0, Math.min(LEARN_STEPS.length, Math.round(steps)));
  if (!n) return;
  LEARN_STEPS.forEach((s, i) => {
    if (i < n) learnProgress.done[i] = Math.max(learnProgress.done[i] ?? 0, s.missions.length);
  });
  learnProgress.started = true; // don't reset the synth to step 1's sound when Learn opens
  learnProgress.step = Math.max(learnProgress.step, Math.min(n, LEARN_STEPS.length - 1));
}

/** A copy of the missions finished per step, for autosave. */
export function learnDoneSnapshot(): number[] {
  return [...learnProgress.done];
}

/**
 * Put back exact mission counts per step (from autosave). Like restoreLearnSteps, it never takes progress
 * away, and it reopens Learn at the first unfinished step.
 */
export function restoreLearnDone(done: number[]): void {
  let any = false;
  LEARN_STEPS.forEach((s, i) => {
    const n = Math.max(0, Math.min(s.missions.length, Math.round(done[i] ?? 0)));
    if (n > 0) {
      learnProgress.done[i] = Math.max(learnProgress.done[i] ?? 0, n);
      any = true;
    }
  });
  if (!any) return;
  learnProgress.started = true; // don't reset the synth to step 1's sound when Learn opens
  const firstOpen = LEARN_STEPS.findIndex((s, i) => (learnProgress.done[i] ?? 0) < s.missions.length);
  learnProgress.step = Math.max(learnProgress.step, firstOpen === -1 ? LEARN_STEPS.length - 1 : firstOpen);
}

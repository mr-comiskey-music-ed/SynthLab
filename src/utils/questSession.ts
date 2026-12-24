import { useEffect, useRef } from 'react';
import { SynthParams } from '../types';
import type { AspectResult } from './patchScore';

/**
 * Where a student is in the Challenges, and every patch they're in the middle of building. Memory only
 * (gone when the page closes), but kept outside the screens so that looking at another tab loses nothing.
 */
export const questSession = {
  question: null as number | null,
  ticket: null as number | null,
  patch: null as number | null,
  /** Which Ear Training questions show their tones the other way round (shuffled once per visit). */
  swapped: [] as boolean[],
  /** Unfinished Patch Master patches and the hints shown for each. */
  patchWork: {} as Record<string, SynthParams>,
  /** The last Patch Master submission for each: the sound that was sent in and how each part did. */
  patchChecks: {} as Record<string, { params: SynthParams; aspects: AspectResult[] }>,
  patchHints: {} as Record<string, { key: string; text: string }[]>,
};

/**
 * Keeps the patch being built for `id` up to date as knobs turn. The patch that was already on the synth
 * when the screen opened belongs to some other screen, so it isn't kept until this screen loads its own.
 * (Every load and every knob move makes a new object, which is what tells them apart.)
 */
export function useKeepDraft(id: string | null, params: SynthParams, keep: (id: string, p: SynthParams) => void) {
  const notMine = useRef(params);
  useEffect(() => {
    if (id === null) {
      notMine.current = params;
      return;
    }
    if (params !== notMine.current) keep(id, params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, params]);
}

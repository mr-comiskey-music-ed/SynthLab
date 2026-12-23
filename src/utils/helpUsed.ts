import { useSyncExternalStore } from 'react';
import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS } from './presets';

/**
 * Help a student has used that changes what a task is worth: Synth Doctor clues opened (each costs points)
 * and Patch Master answers revealed (later tries don't count). Kept outside the Challenges screen, and in
 * autosave and the submission code, so leaving the tab, reloading or restoring doesn't wipe it.
 */
export interface HelpUsed {
  /** Synth Doctor ticket id -> clues opened (1 or 2). */
  clues: Record<string, number>;
  /** Patch Master ids whose answer was revealed. */
  revealed: string[];
}

let state: HelpUsed = { clues: {}, revealed: [] };
const listeners = new Set<() => void>();
const set = (next: HelpUsed) => {
  state = next;
  listeners.forEach((f) => f());
};

export const helpUsed = () => state;
export const useHelpUsed = () =>
  useSyncExternalStore((f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  }, helpUsed);

export const openClueFor = (id: string) => set({ ...state, clues: { ...state.clues, [id]: Math.min(2, (state.clues[id] ?? 0) + 1) } });
export const revealPatch = (id: string) => state.revealed.includes(id) || set({ ...state, revealed: [...state.revealed, id] });

/** Check something read from storage or a code before using it. Undefined when there's nothing in it. */
export function cleanHelp(clues: unknown, revealed: unknown): HelpUsed | undefined {
  const raw = (clues && typeof clues === 'object' ? clues : {}) as Record<string, unknown>;
  const out: HelpUsed = { clues: {}, revealed: [] };
  for (const { id } of SYNTH_DOCTOR_TICKETS) {
    const n = Math.max(0, Math.min(2, Math.round(Number(raw[id]) || 0)));
    if (n) out.clues[id] = n;
  }
  if (Array.isArray(revealed)) out.revealed = PATCH_MATCHER_CHALLENGES.filter((p) => revealed.includes(p.id)).map((p) => p.id);
  return Object.keys(out.clues).length || out.revealed.length ? out : undefined;
}

/** Both sets of help combined: help already used is never taken back. */
export function mergeHelp(a: HelpUsed | undefined, b: HelpUsed | undefined): HelpUsed {
  const clues = { ...(a?.clues ?? {}) };
  for (const [id, n] of Object.entries(b?.clues ?? {})) clues[id] = Math.max(clues[id] ?? 0, n);
  return { clues, revealed: [...new Set([...(a?.revealed ?? []), ...(b?.revealed ?? [])])] };
}

export const restoreHelp = (h: HelpUsed | undefined) => {
  if (h) set(mergeHelp(state, h));
};

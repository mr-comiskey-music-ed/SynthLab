import { useSyncExternalStore } from 'react';

/**
 * The help a student has already opened: Synth Doctor clues (they cost points), Patch Master hints, and
 * revealed answers (new tries stop counting). Kept here, and in the browser autosave, so switching tabs
 * or reloading can't hand the clue points back or make a revealed patch count again.
 */
export interface HelpUsed {
  clues: Record<string, number>;
  hints: Record<string, { key: string; text: string }[]>;
  revealed: Record<string, boolean>;
}

const EMPTY: HelpUsed = { clues: {}, hints: {}, revealed: {} };
let help: HelpUsed = EMPTY;
const listeners = new Set<() => void>();

export const helpSnapshot = (): HelpUsed => help;
const set = (next: HelpUsed) => {
  help = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useHelpUsed = (): HelpUsed => useSyncExternalStore(subscribe, helpSnapshot);

export const setClues = (ticketId: string, n: number) => set({ ...help, clues: { ...help.clues, [ticketId]: n } });
export const addHint = (patchId: string, hint: { key: string; text: string }) =>
  set({ ...help, hints: { ...help.hints, [patchId]: [...(help.hints[patchId] ?? []), hint] } });
export const reveal = (patchId: string) => set({ ...help, revealed: { ...help.revealed, [patchId]: true } });

export const hasHelp = (h?: HelpUsed): boolean =>
  !!h && (Object.keys(h.clues).length > 0 || Object.keys(h.hints).length > 0 || Object.keys(h.revealed).length > 0);

/** Bring back saved help, keeping whichever side opened more. */
export function restoreHelp(saved?: HelpUsed) {
  if (!hasHelp(saved)) return;
  const clues = { ...help.clues };
  for (const [id, n] of Object.entries(saved!.clues)) clues[id] = Math.max(n, clues[id] ?? 0);
  const hints = { ...help.hints };
  for (const [id, h] of Object.entries(saved!.hints)) if (h.length > (hints[id]?.length ?? 0)) hints[id] = h;
  set({ clues, hints, revealed: { ...saved!.revealed, ...help.revealed } });
}

/** Anything read back from storage is checked before it is used. */
export function cleanHelp(raw: unknown): HelpUsed {
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObj(raw)) return EMPTY;
  const out: HelpUsed = { clues: {}, hints: {}, revealed: {} };
  if (isObj(raw.clues))
    for (const [id, n] of Object.entries(raw.clues)) if (typeof n === 'number' && n >= 1) out.clues[id] = Math.min(2, Math.round(n));
  if (isObj(raw.hints))
    for (const [id, list] of Object.entries(raw.hints)) {
      if (!Array.isArray(list)) continue;
      const ok = list
        .filter((h): h is { key: string; text: string } => isObj(h) && typeof h.key === 'string' && typeof h.text === 'string')
        .slice(0, 4)
        .map((h) => ({ key: h.key.slice(0, 40), text: h.text.slice(0, 400) }));
      if (ok.length) out.hints[id] = ok;
    }
  if (isObj(raw.revealed)) for (const [id, v] of Object.entries(raw.revealed)) if (v === true) out.revealed[id] = true;
  return out;
}

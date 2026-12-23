import React, { useEffect, useRef, useState } from 'react';
import type { WorkSnapshot } from '../utils/autosave';
import { LEARN_STEPS } from '../utils/learnSteps';
import { Check, AlertTriangle } from 'lucide-react';

export type SaveStatus = 'idle' | 'saved' | 'failed';

/**
 * Small pop-up beside the Grade Report tab: appears for a few seconds after each save so students
 * can see their work is being kept. The "Not saving" warning stays up until it's resolved.
 */
export const SaveIndicator: React.FC<{ status: SaveStatus; savedAt: number | null }> = ({ status, savedAt }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (status !== 'saved' || !savedAt) return;
    setShow(true);
    const timer = window.setTimeout(() => setShow(false), 4000);
    return () => window.clearTimeout(timer);
  }, [status, savedAt]);

  if (status === 'failed') {
    return (
      <div
        className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono border whitespace-nowrap bg-slate-900 text-amber-300 border-amber-500/40"
        title="This browser is blocking saving. Your work will be lost if you close this tab. Make a code on the Turn In tab to keep it."
      >
        <AlertTriangle className="w-3 h-3" />
        <span>Not saving</span>
      </div>
    );
  }
  if (status !== 'saved' || !show) return null;
  const time = savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div
      className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap bg-slate-900 text-slate-300 border border-white/10"
      title="Your work is saved in this browser on this computer. You still turn in your code."
    >
      <Check className="w-3 h-3" />
      <span>Saved{time ? ` ${time}` : ''}</span>
    </div>
  );
};

/** What's in a save, in a few words: "3 finished tasks, Learn 4 of 9 steps, and 2 saved sounds (Wobble Bass, Rain)". */
function describeWork(w: WorkSnapshot): string {
  const parts: string[] = [];
  const n = w.tasks.length;
  if (n) parts.push(`${n} finished task${n === 1 ? '' : 's'}`);
  const steps = LEARN_STEPS.filter((s, i) => (w.learnDone[i] ?? 0) >= s.missions.length).length;
  if (steps) parts.push(`Learn ${steps} of ${LEARN_STEPS.length} steps`);
  const names = Object.values(w.briefs).map((b) => b.name).filter((x): x is string => !!x);
  const sounds = Object.keys(w.briefs).length;
  if (sounds) {
    const shown = names.slice(0, 3).join(', ');
    const more = names.length > 3 ? ', …' : '';
    parts.push(`${sounds} saved sound${sounds === 1 ? '' : 's'}${shown ? ` (${shown}${more})` : ''}`);
  }
  if (!parts.length) return 'some progress';
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** Shown on load when this browser has saved work from an earlier visit. Restore is the default. */
export const RestorePrompt: React.FC<{
  saved: { snapshot: WorkSnapshot; savedAt: number };
  /** The assignment that comes back with it, if any. */
  assignment?: string;
  onRestore: () => void;
  /** Bring the work back without the assignment, so every task counts. */
  onRestoreWholeSite: () => void;
  onStartFresh: () => void;
}> = ({ saved, assignment, onRestore, onRestoreWholeSite, onStartFresh }) => {
  const when = new Date(saved.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const restoreRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const named = assignment && assignment !== 'SYNTH_LAB_01';
  useEffect(() => { restoreRef.current?.focus(); }, []);
  // Keep Tab inside the buttons; Escape takes the safe choice (Restore).
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onRestore(); return; }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const buttons = [...(boxRef.current?.querySelectorAll('button') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  };
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-title"
      aria-describedby="restore-desc"
      onKeyDown={onKeyDown}
    >
      <div ref={boxRef} className="w-full max-w-sm rounded-xl border border-white/15 bg-slate-900 p-5 shadow-xl">
        <h2 id="restore-title" className="font-mono text-base font-bold text-white">Restore your last session?</h2>
        <p id="restore-desc" className="mt-2 text-sm text-slate-300">
          This browser saved {describeWork(saved.snapshot)} on {when}
          {!assignment ? '' : assignment === 'SYNTH_LAB_01' ? ', for the assignment in your teacher’s link' : `, for the assignment “${assignment}”`}.
        </p>
        <div className={`mt-4 flex gap-2 ${assignment ? 'flex-col' : ''}`}>
          <button
            ref={restoreRef}
            type="button"
            onClick={onRestore}
            className="flex-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm font-bold text-slate-950 hover:bg-white"
          >
            {assignment ? <span className="break-words">{named ? `Continue “${assignment}”` : 'Continue the assignment'}</span> : 'Restore'}
          </button>
          {assignment && (
            <button
              type="button"
              onClick={onRestoreWholeSite}
              className="flex-1 rounded-lg border border-white/20 bg-slate-800 px-3 py-2 font-mono text-sm text-slate-200 hover:bg-slate-700"
            >
              Use the whole site
            </button>
          )}
          <button
            type="button"
            onClick={onStartFresh}
            className="flex-1 rounded-lg border border-white/20 bg-slate-800 px-3 py-2 font-mono text-sm text-slate-200 hover:bg-slate-700"
          >
            Start Fresh
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          {assignment ? 'The first two keep your work. With the whole site, every task counts. ' : ''}Not yours? Start fresh.
        </p>
      </div>
    </div>
  );
};

/** After Start Fresh: the old save stays until new work replaces it, so it can still be brought back. */
export const UndoFreshBar: React.FC<{ onUndo: () => void; onDismiss: () => void }> = ({ onUndo, onDismiss }) => (
  <div role="status" className="fixed bottom-4 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-3 rounded-lg border border-white/15 bg-slate-900 px-4 py-2 text-sm text-slate-200 shadow-xl">
    <span>Started fresh.</span>
    <button type="button" onClick={onUndo} className="font-bold text-white underline underline-offset-2 hover:text-slate-200">
      Undo
    </button>
    <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-slate-400 hover:text-white">
      ×
    </button>
  </div>
);

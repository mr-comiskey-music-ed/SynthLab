import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';

/**
 * "Ticket 3 of 10" with previous/next, plus a small picker that shows which ones are done.
 * Replaces a row of ten number buttons that crowded the quest headers.
 */
export const TicketNav: React.FC<{
  noun: string;
  count: number;
  index: number;
  onPick: (i: number) => void;
  isDone: (i: number) => boolean;
  /** Tooltip for one item in the picker. */
  itemTitle?: (i: number) => string;
  doneLabel?: string;
  /** Not part of the teacher's assignment: dimmed, and marked "extra". */
  isExtra?: (i: number) => boolean;
}> = ({ noun, count, index, onPick, isDone, itemTitle, doneLabel = 'done', isExtra }) => {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const doneCount = Array.from({ length: count }, (_, i) => isDone(i)).filter(Boolean).length;
  const step = 'p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 disabled:opacity-40 disabled:pointer-events-none';

  return (
    <div ref={boxRef} className="relative flex items-center gap-1">
      <button type="button" className={step} disabled={index === 0} onClick={() => onPick(index - 1)} aria-label={`Previous ${noun.toLowerCase()}`}>
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/10 text-xs font-mono font-bold flex items-center gap-1.5"
      >
        {noun} {index + 1} of {count}
        {isDone(index) && <Check className="w-3.5 h-3.5 text-emerald-400" aria-label={doneLabel} />}
        <span className="text-slate-400 font-normal">· {doneCount} {doneLabel}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>
      <button type="button" className={step} disabled={index === count - 1} onClick={() => onPick(index + 1)} aria-label={`Next ${noun.toLowerCase()}`}>
        <ChevronRight className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 p-2 rounded-lg bg-slate-900 border border-white/15 shadow-xl grid grid-cols-5 gap-1 w-max">
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              title={`${itemTitle?.(i) ?? ''}${isExtra?.(i) ? ' (extra, not graded)' : ''}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => {
                onPick(i);
                setOpen(false);
              }}
              className={`w-11 py-1 rounded text-xs font-mono font-bold flex items-center justify-center gap-0.5 ${
                i === index
                  ? 'bg-slate-200 text-slate-950'
                  : isDone(i)
                  ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              } ${isExtra?.(i) && i !== index ? 'opacity-45' : ''}`}
            >
              {i + 1}
              {isDone(i) && <Check className="w-3 h-3" aria-label={doneLabel} />}
            </button>
          ))}
          {isExtra && Array.from({ length: count }, (_, i) => i).some(isExtra) && (
            <p className="col-span-5 text-[11px] text-slate-400 text-center pt-0.5">Faded = extra, not graded</p>
          )}
        </div>
      )}
    </div>
  );
};

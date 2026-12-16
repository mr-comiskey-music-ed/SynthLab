import React, { useEffect, useRef, useState } from 'react';

export type HelpSection = 'vco' | 'filter' | 'envelope' | 'lfo';

/** One-line reminders of what each section does (the long version is in Learn), plus its jargon. */
const HELP: Record<HelpSection, { title: string; what: string; terms: [string, string][] }> = {
  vco: {
    title: 'Oscillators',
    what: 'Make the raw tone. The wave shape sets how bright or soft it starts out.',
    terms: [['VCO', 'voltage-controlled oscillator, the tone source']],
  },
  filter: {
    title: 'Filter',
    what: 'Removes harmonics. Lower Cutoff sounds darker; Resonance adds a ring at the cutoff.',
    terms: [
      ['VCF', 'voltage-controlled filter'],
      ['Q', 'another name for Resonance'],
      ['2-Pole / 4-Pole', 'how steep the cut is; 4-Pole cuts harder'],
      ['Key Track', 'opens the filter more on higher notes'],
    ],
  },
  envelope: {
    title: 'Envelopes',
    what: 'Shape each note over time: Attack, Decay, Sustain, Release. Amp EG moves the volume; Filter EG moves the cutoff.',
    terms: [['EG', 'envelope generator']],
  },
  lfo: {
    title: 'LFO',
    what: 'A slow wave that moves another setting for you: pitch (vibrato), cutoff (wah) or pulse width.',
    terms: [['LFO', 'low-frequency oscillator']],
  },
};

/** A small "?" beside a section title. Click or tap for a short reminder; click outside or Escape closes it. */
export const SectionHelp: React.FC<{ section: HelpSection; light?: boolean }> = ({ section, light }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const h = HELP[section];
  return (
    <span ref={ref} className="relative inline-flex normal-case tracking-normal">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`What does the ${h.title.toLowerCase()} section do?`}
        className={`w-4 h-4 rounded-full text-[11px] font-bold leading-none flex items-center justify-center border ${
          light ? 'border-slate-500/60 text-slate-700 hover:bg-black/10' : 'border-white/30 text-slate-300 hover:bg-white/10'
        }`}
      >
        ?
      </button>
      {open && (
        <span
          role="note"
          className="absolute left-0 top-full mt-1.5 z-30 w-64 p-2.5 rounded-lg bg-slate-900 border border-white/15 shadow-xl text-left font-sans text-xs font-normal text-slate-200 leading-snug"
        >
          <b className="block text-white mb-0.5">{h.title}</b>
          {h.what}
          <span className="block mt-1.5 pt-1.5 border-t border-white/10 text-[11px] text-slate-400">
            {h.terms.map(([t, d]) => (
              <span key={t} className="block">
                <b className="text-slate-200">{t}</b>: {d}
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
};

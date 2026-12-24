import React, { useEffect, useRef } from 'react';
import { SubtractiveEngine } from '../audio/synthEngine';
import { useMissionStrip, measureHeader } from './useMissionStrip';
import { CheckCircle2, ChevronRight, ChevronLeft, Volume2, RotateCcw, Circle, ArrowDown, ArrowUp, Lock } from 'lucide-react';

// The pieces Learn and the synth guides share, so a fix to one is a fix to both: the "Try it" box, the
// mission strip that pins under the header, the step chips, and the Back / Reset / Next row.

export type Lesson = ReturnType<typeof useLessonScroll>;

/**
 * Keeps the lesson and the synth together on short screens (Chromebooks). The lesson card sits above the
 * synth, so turning a knob means scrolling the "Try it" box away; as it reaches the header it pops out into a
 * slim pinned strip with the current mission and Listen. `watch` is whatever redraws the card (step, finished).
 */
export function useLessonScroll(...watch: unknown[]) {
  const cardRef = useRef<HTMLDivElement>(null);
  const missionsRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const { shown: stripShown, headerBottom } = useMissionStrip(missionsRef, stripRef, shellRef, watch);

  /** Scroll the page so an element's top sits just under the sticky header. */
  const scrollUnderHeader = (el: Element | null, gap = 12) => {
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = el.getBoundingClientRect().top + window.scrollY - measureHeader() - gap;
    window.scrollTo({ top: Math.max(0, top), behavior: calm ? 'auto' : 'smooth' });
  };
  /** Bring part of the synth into view, leaving room for the strip (it wraps taller on phones). */
  const showBelowStrip = (el: Element | null) => scrollUnderHeader(el, (stripRef.current?.offsetHeight ?? 52) + 12);
  /** A new step starts with reading: bring the top of the lesson back into view if it scrolled away. */
  const backToTop = () =>
    requestAnimationFrame(() => {
      const card = cardRef.current;
      if (card && card.getBoundingClientRect().top < measureHeader()) scrollUnderHeader(card);
    });

  return { cardRef, missionsRef, stripRef, shellRef, stripShown, headerBottom, scrollUnderHeader, showBelowStrip, backToTop };
}

/** One mission per listen: the notes of a chord arrive together, so the rest of that burst is ignored. */
const TICK_GAP_MS = 400;

/**
 * Ticks the current mission when its settings are right AND a note is heard with them: either a note starts
 * (Listen, the on-screen keys, the computer keyboard or MIDI), or the setting gets there while one is held.
 * `isRight` and `advance` are always the latest ones; `settings` is whatever object the knobs change.
 */
export function useMissionTick(engine: SubtractiveEngine, settings: unknown, isRight: () => boolean, advance: () => void) {
  const latest = useRef({ isRight, advance });
  latest.current = { isRight, advance };
  const last = useRef(-TICK_GAP_MS);
  const tick = useRef(() => {});
  tick.current = () => {
    if (performance.now() - last.current < TICK_GAP_MS || !latest.current.isRight()) return;
    last.current = performance.now();
    latest.current.advance();
  };
  useEffect(() => engine.subscribeEnvelope((isHeld) => isHeld && tick.current()), [engine]);
  useEffect(() => {
    if (!engine.isNoteHeld() || !latest.current.isRight()) return;
    // Right after another mission ticked, wait out the gap, then look again.
    const wait = Math.max(0, TICK_GAP_MS - (performance.now() - last.current));
    const timer = setTimeout(() => engine.isNoteHeld() && tick.current(), wait);
    return () => clearTimeout(timer);
  }, [engine, settings]);
}

/** Where the student is in a step's missions. */
export interface MissionState {
  /** Mission wording, in order. */
  texts: string[];
  /** How many are finished. */
  done: number;
  /** The current mission's settings are right, and it only needs a note. */
  right: boolean;
  /** A later mission's setting is on instead (its number, from 0), or -1. */
  ahead: number;
  isPlaying: boolean;
  onListen: () => void;
}

const listenLook = (right: boolean) => `bg-slate-100 hover:bg-white text-slate-950 ${right ? 'animate-pulse' : ''}`;

/** The "Try it" box: missions in order, Listen, and what to do next. */
export const MissionBox: React.FC<{
  lesson: Lesson;
  missions: MissionState;
  heading: string;
  headingClass: string;
  onFindOnSynth: () => void;
  /** Extra controls at the end of the row (Learn's "Skip this step"). */
  children?: React.ReactNode;
}> = ({ lesson, missions: m, heading, headingClass, onFindOnSynth, children }) => {
  const complete = m.done >= m.texts.length;
  // Every message this step can show. They share one spot by the Listen button that is always as tall as the
  // tallest one, so the card (and the synth below it) never moves when a setting comes right.
  const statuses = [
    { on: complete, tone: 'text-emerald-300', text: 'Step done!' },
    { on: !complete && m.right, tone: 'text-emerald-300', text: '✓ Set. Now press Listen or play a key.' },
    { on: !complete && !m.right && m.ahead > -1, tone: 'text-amber-200', text: `That's the setting for mission ${Math.max(m.ahead, 0) + 1}. Do this one first.` },
    { on: !complete && !m.right && m.ahead === -1, tone: 'text-slate-400', text: 'Change the setting, then listen (or play the keys).' },
  ];
  return (
    <div
      ref={lesson.missionsRef}
      className={`p-3 rounded-lg border flex flex-col gap-2.5 transition-[opacity,background-color,border-color] duration-300 motion-reduce:transition-none ${
        // Popped out into the strip: the box stays put (and usable), just quieter.
        lesson.stripShown ? 'bg-transparent border-dashed border-white/25 opacity-75' : 'bg-black/40 border-white/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-bold uppercase tracking-wider font-mono ${headingClass}`}>{heading}</span>
        <button
          type="button"
          onClick={onFindOnSynth}
          className="text-[11px] font-mono text-amber-200/90 hover:text-amber-100 underline underline-offset-2 decoration-amber-400/50 flex items-center gap-1"
        >
          Find it on the synth <ArrowDown className="w-3 h-3" />
        </button>
      </div>
      <ol className="space-y-1.5">
        {m.texts.map((text, i) => {
          const isDone = i < m.done;
          const isCurrent = i === m.done;
          return (
            <li key={i} className={`flex items-start gap-2 text-xs ${isDone ? 'text-emerald-300' : isCurrent ? 'text-slate-100' : 'text-slate-400'}`}>
              {isDone ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <Circle className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-amber-400' : 'text-slate-600'}`} />
              )}
              <span>{text}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2 mt-auto">
        <button
          type="button"
          onClick={m.onListen}
          className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all ${listenLook(m.right)}`}
        >
          <Volume2 className="w-4 h-4" />
          <span className="grid text-left">
            <span className={`[grid-area:1/1] ${m.isPlaying ? '' : 'invisible'}`}>Playing…</span>
            <span className={`[grid-area:1/1] ${m.isPlaying ? 'invisible' : ''}`}>Listen</span>
          </span>
        </button>
        <span className="flex-1 min-w-[9rem] grid items-center text-[11px] font-mono" data-testid="mission-status">
          {statuses.map((s, k) => (
            <span key={k} className={`[grid-area:1/1] ${s.tone} ${s.on ? '' : 'invisible'}`}>
              {s.text}
            </span>
          ))}
        </span>
        {children}
      </div>
    </div>
  );
};

/** Pinned under the header while the student is down at the synth. */
export const MissionStrip: React.FC<{
  lesson: Lesson;
  missions: MissionState;
  stepNumber: number;
  title: string;
  canNext: boolean;
  nextLabel: string;
  onNext: () => void;
  testId: string;
}> = ({ lesson, missions: m, stepNumber, title, canNext, nextLabel, onNext, testId }) => {
  const complete = m.done >= m.texts.length;
  return (
    <>
    {/* The outline that flies between the "Try it" box and the strip (see useMissionStrip) */}
    <div ref={lesson.shellRef} aria-hidden="true" className="fixed z-40 opacity-0 pointer-events-none rounded-lg border-2 border-amber-400 bg-slate-950/90" />
    <div
      className="fixed inset-x-0 z-40 px-3 sm:px-4 pointer-events-none"
      style={{ top: lesson.headerBottom }}
      aria-hidden={!lesson.stripShown}
      inert={!lesson.stripShown}
      data-testid={testId}
    >
      <div
        ref={lesson.stripRef}
        className={`max-w-7xl mx-auto mt-1.5 rounded-lg border border-white/20 bg-slate-950/95 backdrop-blur-md shadow-[0_6px_18px_rgba(0,0,0,0.5)] px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 ${
          lesson.stripShown ? 'pointer-events-auto' : 'opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={() => lesson.scrollUnderHeader(lesson.cardRef.current)}
          title="Back up to the lesson"
          className="flex items-center gap-2 shrink-0 text-left rounded hover:bg-white/5 -m-1 p-1"
        >
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-950 font-bold text-xs">{stepNumber}</span>
          <span className="text-xs font-bold text-white leading-tight">
            {title}
            <span className="block text-[11px] font-mono font-normal text-amber-200/80">
              Lesson <ArrowUp className="inline w-3 h-3 -mt-0.5" />
            </span>
          </span>
        </button>

        <span className="flex-1 min-w-[12rem] flex items-start gap-2 text-sm leading-snug">
          {complete ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
          ) : (
            <Circle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
          )}
          <span className={complete ? 'text-emerald-200' : 'text-slate-100'}>
            {complete ? 'Step done!' : m.texts[m.done]}
            <span className="ml-2 text-[11px] font-mono text-slate-400 whitespace-nowrap">
              {Math.min(m.done + (complete ? 0 : 1), m.texts.length)} of {m.texts.length}
            </span>
          </span>
        </span>

        <span className="flex items-center gap-2 shrink-0">
          {!complete && m.right && <span className="hidden md:inline text-[11px] font-mono text-emerald-300">Settings look right!</span>}
          <button
            type="button"
            onClick={m.onListen}
            className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all ${
              complete ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15' : listenLook(m.right)
            }`}
          >
            <Volume2 className="w-4 h-4" />
            {m.isPlaying ? 'Playing…' : 'Listen'}
          </button>
          {canNext && (
            <button
              type="button"
              onClick={onNext}
              className="px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 bg-slate-100 hover:bg-white text-slate-950"
            >
              {nextLabel} <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </span>
      </div>
    </div>
    </>
  );
};

/** Jump to any step already reached: numbers plus short topic names. */
export const StepChips: React.FC<{
  label: string;
  steps: { title: string; short: string; complete: boolean; skipped?: boolean }[];
  current: number;
  reachable: (i: number) => boolean;
  lockedHint: string;
  onGo: (i: number) => void;
  children?: React.ReactNode;
}> = ({ label, steps, current, reachable, lockedHint, onGo, children }) => (
  <div className="flex flex-wrap items-center gap-1 mt-3 pt-2 border-t border-white/10" role="group" aria-label={label}>
    {steps.map((st, i) => {
      const here = i === current;
      const open = reachable(i);
      return (
        <button
          key={i}
          type="button"
          disabled={!open}
          onClick={() => onGo(i)}
          title={`${i + 1}. ${st.title}${open ? '' : ` (${lockedHint})`}`}
          aria-current={here ? 'step' : undefined}
          className={`px-1.5 py-0.5 rounded text-[11px] font-mono leading-4 border flex items-center gap-1 transition-colors disabled:cursor-not-allowed disabled:text-slate-400 disabled:border-dashed disabled:border-white/15 disabled:bg-transparent ${
            here
              ? 'bg-slate-200 text-slate-950 border-white font-bold'
              : st.complete
              ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/20'
              : 'bg-black/30 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          {open ? (
            <span className={here ? '' : st.complete ? 'text-emerald-300' : 'text-slate-400'}>
              {here ? i + 1 : st.complete ? '✓' : st.skipped ? '–' : i + 1}
            </span>
          ) : (
            <Lock className="w-3 h-3" aria-label="Locked" />
          )}
          {st.short}
        </button>
      );
    })}
    {children}
  </div>
);

/** Back, Reset sound, and Next. */
export const StepNav: React.FC<{
  onBack: (() => void) | null;
  onReset: () => void;
  resetTitle: string;
  canNext: boolean;
  nextLabel: string;
  onNext: () => void;
}> = ({ onBack, onReset, resetTitle, canNext, nextLabel, onNext }) => (
  <div className="flex items-center justify-between mt-2 text-xs">
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={!onBack}
        onClick={onBack ?? undefined}
        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none text-slate-300 flex items-center gap-1"
      >
        <ChevronLeft className="w-4 h-4" />
        Back
      </button>
      <button
        type="button"
        onClick={onReset}
        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1"
        title={resetTitle}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Reset sound
      </button>
    </div>
    <button
      type="button"
      disabled={!canNext}
      onClick={onNext}
      className={`px-4 py-1.5 rounded font-bold flex items-center gap-1 transition-all ${
        canNext ? 'bg-slate-100 hover:bg-white text-slate-950' : 'bg-slate-800 text-slate-400 cursor-not-allowed'
      }`}
    >
      <span>{nextLabel}</span>
      <ChevronRight className="w-4 h-4" />
    </button>
  </div>
);

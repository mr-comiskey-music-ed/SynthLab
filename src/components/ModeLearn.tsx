import React, { useEffect, useId, useRef, useState } from 'react';
import { ThemeMode, SynthParams } from '../types';
import { SubtractiveEngine } from '../audio/synthEngine';
import { AdsrVisualizer } from './AdsrVisualizer';
import { WaveformIcon } from './WaveformIcons';
import { LEARN_STEPS, LEARN_BASE, FlowPart, fillKnobNames } from '../utils/learnSteps';
import { playPhrase } from '../utils/playback';
import { learnProgress } from '../utils/learnProgress';
import { CheckCircle2, ChevronRight, ChevronLeft, Volume2, RotateCcw, Circle, Ear, Trophy, ArrowRight, ArrowDown, ArrowUp, Activity, Compass, Lock } from 'lucide-react';

interface ModeLearnProps {
  engine: SubtractiveEngine;
  theme: ThemeMode;
  params: SynthParams;
  onLoadParams: (p: SynthParams) => void;
  /** Glow a panel on the synth ('vco', 'filter', 'envelope', 'lfo'), or null for none. */
  onHighlight: (section: string | null) => void;
  onGoToChallenges: () => void;
  /** Opens one of the optional synth guides (offered only once Learn is finished). */
  onOpenGuide?: (guide: 'soundtrap' | 'retro') => void;
}

// Progress lives for this visit only (nothing is stored), and survives switching tabs.
// It is shared so the Grade Report can tell whether the student went through Learn.
const progress = learnProgress;

const CAPTIONS: Record<FlowPart, string> = {
  osc: 'Oscillators make the raw tone',
  noise: 'Noise adds hiss and air',
  filter: 'Filter removes harmonics: bright to dark',
  amp: 'Amp sets the loudness',
  filterEnv: 'Filter EG moves the cutoff over each note',
  ampEnv: 'Amp EG shapes the loudness of each note',
  lfo: 'LFO wobbles pitch, cutoff or pulse width',
};

/**
 * The whole signal path as a diagram, with this step's parts lit.
 * Sound flows left to right along the top; the things that MOVE settings sit underneath,
 * each with a dashed arrow into exactly what it moves.
 */
const FlowStrip: React.FC<{ lit: FlowPart[] }> = ({ lit }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const mk = { flow: `flow-arrow-${uid}`, on: `mod-arrow-on-${uid}`, off: `mod-arrow-off-${uid}` };
  const on = (p: FlowPart) => lit.includes(p);
  // Lit parts take their synth section's color (the same four as the panel dots and the header bars):
  // oscillators amber, filter red, envelopes green, LFO blue. The amp has no section, so it lights silver.
  const SECTION: Record<FlowPart, string> = {
    osc: '#f59e0b',
    noise: '#f59e0b',
    filter: '#ef4444',
    filterEnv: '#10b981',
    ampEnv: '#10b981',
    lfo: '#3b82f6',
    amp: '#e2e8f0',
  };
  const box = (p: FlowPart) =>
    on(p)
      ? { fill: SECTION[p], stroke: 'rgba(255,255,255,0.55)', text: '#0b0f17' }
      : { fill: 'rgba(0,0,0,0.4)', stroke: 'rgba(255,255,255,0.14)', text: '#94a3b8' };
  const FONT = "'Barlow Semi Condensed', 'Barlow', system-ui, sans-serif";
  const Block: React.FC<{ part: FlowPart; x: number; y: number; w: number; h: number; label: string }> = ({ part, x, y, w, h, label }) => {
    const c = box(part);
    return (
      <g style={on(part) ? { filter: `drop-shadow(0 1px 4px ${SECTION[part]}99)` } : undefined}>
        <rect x={x} y={y} width={w} height={h} rx={7} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} />
        <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill={c.text} fontFamily={FONT} letterSpacing="0.06em">
          {label}
        </text>
      </g>
    );
  };
  // A modulator's arrow takes its section color when that modulator is the lit one.
  const mod = (p: FlowPart) => (on(p) ? SECTION[p] : 'rgba(148,163,184,0.45)');
  const sound = 'rgba(203,213,225,0.7)';

  return (
    <div className="w-full md:flex-1 md:max-w-[46rem] min-w-0" aria-label="Signal path">
      <svg viewBox="0 0 700 100" className="w-full h-auto block" role="img" aria-label="Oscillators and noise go through the filter and amp to the speaker; the filter envelope, amp envelope and LFO move settings along the way">
        <defs>
          <marker id={mk.flow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 z" fill={sound} />
          </marker>
          <marker id={mk.on} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 z" fill="context-stroke" />
          </marker>
          <marker id={mk.off} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 z" fill="rgba(148,163,184,0.6)" />
          </marker>
        </defs>

        {/* Sound path, left to right */}
        <Block part="noise" x={0} y={0} w={120} h={20} label="NOISE" />
        <Block part="osc" x={0} y={24} w={120} h={30} label="VCO 1 + 2" />
        <path d="M120 10 H190 V39" fill="none" stroke={sound} strokeWidth={1.5} />
        <path d="M120 39 H268" fill="none" stroke={sound} strokeWidth={1.5} markerEnd={`url(#${mk.flow})`} />
        <Block part="filter" x={272} y={24} w={120} h={30} label="FILTER" />
        <path d="M392 39 H508" fill="none" stroke={sound} strokeWidth={1.5} markerEnd={`url(#${mk.flow})`} />
        <Block part="amp" x={512} y={24} w={100} h={30} label="AMP" />
        <path d="M612 39 H648" fill="none" stroke={sound} strokeWidth={1.5} markerEnd={`url(#${mk.flow})`} />
        <text x={672} y={47} textAnchor="middle" fontSize={24}>🔊</text>

        {/* What moves them: dashed arrows into exactly what they move */}
        <Block part="lfo" x={0} y={76} w={120} h={24} label="LFO" />
        <Block part="filterEnv" x={272} y={76} w={120} h={24} label="FILTER EG" />
        <Block part="ampEnv" x={512} y={76} w={100} h={24} label="AMP EG" />

        <path d="M40 76 V56" fill="none" stroke={mod('lfo')} strokeWidth={1.75} strokeDasharray="4 3" markerEnd={`url(#${on('lfo') ? mk.on : mk.off})`} />
        <text x={46} y={69} fontSize={10} fill={mod('lfo')} fontFamily={FONT}>pitch · PW</text>
        <path d="M112 76 V64 H300 V56" fill="none" stroke={mod('lfo')} strokeWidth={1.75} strokeDasharray="4 3" markerEnd={`url(#${on('lfo') ? mk.on : mk.off})`} />
        <text x={150} y={60} fontSize={10} fill={mod('lfo')} fontFamily={FONT}>cutoff</text>
        <path d="M352 76 V56" fill="none" stroke={mod('filterEnv')} strokeWidth={1.75} strokeDasharray="4 3" markerEnd={`url(#${on('filterEnv') ? mk.on : mk.off})`} />
        <text x={358} y={69} fontSize={10} fill={mod('filterEnv')} fontFamily={FONT}>cutoff</text>
        <path d="M562 76 V56" fill="none" stroke={mod('ampEnv')} strokeWidth={1.75} strokeDasharray="4 3" markerEnd={`url(#${on('ampEnv') ? mk.on : mk.off})`} />
        <text x={568} y={69} fontSize={10} fill={mod('ampEnv')} fontFamily={FONT}>volume</text>
      </svg>
    </div>
  );
};

/** Tight labels for the step buttons. */
const SHORT_TITLES = ['Waves', 'Two VCOs', 'Pulse width', 'Noise', 'Cutoff', 'Resonance', 'Amp EG', 'Filter EG', 'LFO'];

const WAVES = [
  { type: 'sawtooth', name: 'Saw', desc: 'every harmonic: bright, buzzy' },
  { type: 'square', name: 'Square', desc: 'odd harmonics: hollow' },
  { type: 'triangle', name: 'Triangle', desc: 'a few: soft, flute-like' },
  { type: 'sine', name: 'Sine', desc: 'none: pure, round' },
];

export const ModeLearn: React.FC<ModeLearnProps> = ({ engine, theme, params, onLoadParams, onHighlight, onGoToChallenges, onOpenGuide }) => {
  const [stepIdx, setStepIdx] = useState(progress.step);
  const [done, setDone] = useState<number[]>(progress.done);
  const [finished, setFinished] = useState(progress.finished);
  const [skipped, setSkipped] = useState<boolean[]>(progress.skipped);
  const [isPlaying, setIsPlaying] = useState(false);
  const step = LEARN_STEPS[stepIdx];
  const missionsDone = done[stepIdx];
  const stepComplete = missionsDone >= step.missions.length;
  const current = step.missions[missionsDone];

  // Latest values for the "did they listen?" check, which runs from an engine callback.
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const stateRef = useRef({ stepIdx, done });
  stateRef.current = { stepIdx, done };

  useEffect(() => {
    progress.step = stepIdx;
    progress.done = done;
    progress.finished = finished;
    progress.skipped = skipped;
  }, [stepIdx, done, finished, skipped]);

  const loadStep = (idx: number) => onLoadParams({ ...LEARN_BASE, ...LEARN_STEPS[idx].start });

  // First visit: load step 1's starting patch. Glow the step's panel while Learn is open.
  useEffect(() => {
    if (!progress.started) {
      progress.started = true;
      loadStep(stepIdx);
    }
    return () => onHighlight(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    onHighlight(finished ? null : step.knob ? `${step.section}+${step.knob}` : step.section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx, finished]);

  // A mission counts once its settings are right AND a note is heard with them
  // (from Listen, the on-screen keys, the computer keyboard or MIDI).
  // One mission per listen: notes of a chord arrive together, so ignore the rest of that burst.
  const lastAdvanceRef = useRef(0);
  useEffect(() => {
    return engine.subscribeEnvelope((isHeld) => {
      if (!isHeld || performance.now() - lastAdvanceRef.current < 400) return;
      const i = stateRef.current.stepIdx;
      const m = LEARN_STEPS[i].missions[stateRef.current.done[i]];
      if (!m || !m.check(paramsRef.current)) return;
      lastAdvanceRef.current = performance.now();
      setDone((prev) => prev.map((n, j) => (j === i ? Math.min(LEARN_STEPS[i].missions.length, n + 1) : n)));
    });
  }, [engine]);

  // --- Keeping the lesson and the synth together on short screens (Chromebooks) ---
  // The lesson card sits above the synth, so turning a knob means scrolling the "Try it" box away.
  // Once it's gone, a slim strip pins under the header with the current mission and Listen.
  const cardRef = useRef<HTMLDivElement>(null);
  const missionsRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [stripShown, setStripShown] = useState(false);
  const [headerBottom, setHeaderBottom] = useState(0);
  const smooth = (): ScrollBehavior =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  // The header is sticky only on wider screens; on phones it scrolls away, so never go above 0.
  const measureHeader = () => Math.max(0, Math.round(document.querySelector('header')?.getBoundingClientRect().bottom ?? 0));

  useEffect(() => {
    const box = missionsRef.current;
    if (!box) return;
    const update = () => {
      const hb = measureHeader();
      setHeaderBottom(hb);
      // Shown only when the "Try it" box has scrolled up behind the header, not when it's below the fold.
      setStripShown(box.getBoundingClientRect().bottom < hb + 8);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [stepIdx, finished]);

  /** Scroll the page so an element's top sits just under the sticky header. */
  const scrollUnderHeader = (el: Element | null, gap = 12) => {
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - measureHeader() - gap;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth() });
  };

  /** Bring the glowing synth section into view, below the mission strip. */
  const showOnSynth = () => {
    const ids: Record<string, [string, string]> = {
      vco: ['minilogue-vco-section', 'module-oscillators'],
      filter: ['minilogue-vcf-section', 'module-filter'],
      envelope: ['minilogue-eg-section', 'module-envelopes'],
      lfo: ['minilogue-lfo-section', 'module-lfo-master'],
    };
    const [modern, vintage] = ids[step.section];
    // The strip appears once the lesson scrolls away, so leave room for it too (it wraps taller on phones).
    scrollUnderHeader(document.getElementById(theme === 'studio-retro' ? vintage : modern), (stripRef.current?.offsetHeight ?? 52) + 12);
  };

  const goTo = (idx: number) => {
    if (idx < 0 || idx >= LEARN_STEPS.length) return;
    setFinished(false);
    setStepIdx(idx);
    loadStep(idx);
    // A new step starts with reading: bring the top of the lesson back into view if it scrolled away.
    requestAnimationFrame(() => {
      const card = cardRef.current;
      if (card && card.getBoundingClientRect().top < measureHeader()) scrollUnderHeader(card);
    });
  };

  const listen = async () => {
    setIsPlaying(true);
    await playPhrase(engine, step.phrase, { onDone: () => setIsPlaying(false) });
  };

  const firstUnfinished = done.findIndex((n, i) => n < LEARN_STEPS[i].missions.length);
  // Once every step has been completed, the student can jump to any step and move on freely:
  // nothing has to be redone just to review.
  const allDone = firstUnfinished === -1;
  // A skipped step stays not done, but the steps after it open up.
  const firstOpen = done.findIndex((n, i) => n < LEARN_STEPS[i].missions.length && !skipped[i]);
  const reachable = (i: number) => allDone || firstOpen === -1 || i <= firstOpen;
  const skippedSteps = LEARN_STEPS.map((_, i) => i).filter((i) => skipped[i] && done[i] < LEARN_STEPS[i].missions.length);

  if (finished) {
    return (
      <div id="mode-learn-overlay" className="rounded-xl bg-[#0f141c] p-5 border border-white/15 shadow-2xl text-slate-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-mono tracking-widest text-emerald-300 uppercase font-bold">
              {skippedSteps.length ? 'End of the walkthrough' : 'Walkthrough complete'}
            </span>
            <h2 className="text-lg font-bold text-white">You’ve been through the whole signal path.</h2>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Oscillators make the raw sound, the filter carves it, the amp shapes its volume, and envelopes and the LFO move things
              for you. Now put it to work: train your ears, fix broken patches, match sounds, and design your own.
            </p>
            {skippedSteps.length > 0 && (
              <p className="text-xs text-slate-300 mt-2 flex flex-wrap items-center gap-1.5">
                <span>Skipped (not done yet):</span>
                {skippedSteps.map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => goTo(i)}
                    className="px-1.5 py-0.5 rounded border border-white/20 text-slate-200 hover:bg-white/10 font-mono"
                  >
                    {i + 1}. {SHORT_TITLES[i] ?? LEARN_STEPS[i].title}
                  </button>
                ))}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <button
              type="button"
              onClick={() => goTo(0)}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono border border-white/10 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Review steps
            </button>
            <button
              type="button"
              onClick={onGoToChallenges}
              className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-mono font-bold uppercase flex items-center gap-1.5"
            >
              <Trophy className="w-4 h-4" /> Go to Challenges <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {onOpenGuide && (
          // Extras for later, kept small so the Challenges stay the clear next step.
          <div className="mt-4 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              <b className="text-slate-300">For later:</b> when you start making sounds in Soundtrap or Logic, these guides show where
              everything you just learned lives on their synths.
            </span>
            <span className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenGuide('soundtrap')}
                className="px-2.5 py-1 rounded border border-sky-400/40 text-sky-200 hover:bg-sky-500/10 flex items-center gap-1"
              >
                <Compass className="w-3.5 h-3.5" /> Soundtrap Synth Guide
              </button>
              <button
                type="button"
                onClick={() => onOpenGuide('retro')}
                className="px-2.5 py-1 rounded border border-sky-400/40 text-sky-200 hover:bg-sky-500/10 flex items-center gap-1"
              >
                <Compass className="w-3.5 h-3.5" /> Retro Synth Guide
              </button>
            </span>
          </div>
        )}
      </div>
    );
  }

  // Only the current step is drawn, so the card fits it (short steps don't leave empty space above the synth).
  // Changing steps brings the lesson's top back into view (see goTo), so the height change never strands the student.
  const right = current ? current.check(params) : false;
  const isLast = stepIdx === LEARN_STEPS.length - 1;
  const goNext = () => (isLast ? setFinished(true) : goTo(stepIdx + 1));
  const canNext = stepComplete || allDone;
  const skipStep = () => {
    setSkipped((prev) => prev.map((v, j) => (j === stepIdx ? true : v)));
    goNext();
  };
  // A later mission's setting is right but this one isn't: say so, so it doesn't look like a silent fail.
  const aheadIdx = current && !right ? step.missions.findIndex((m, k) => k > missionsDone && m.check(params)) : -1;
  const statusText = stepComplete
    ? 'Step done!'
    : right
    ? 'Settings look right. Now listen to it!'
    : 'Change the setting, then listen (or play the keys).';

  const renderStep = (i: number) => {
    const st = LEARN_STEPS[i];
    const md = done[i];
    const active = true;
    const complete = md >= st.missions.length;
    return (
      <div key={i} className="min-w-0">
      {/* Header: step + flow strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-950 font-bold text-sm shrink-0">{i + 1}</span>
          <div>
            <span className="text-[11px] font-mono tracking-widest text-slate-300 uppercase font-bold">
              Step {i + 1} of {LEARN_STEPS.length}
            </span>
            <h2 className="text-lg font-bold text-white leading-tight">{st.title}</h2>
            <p className="text-[11px] font-mono text-amber-200/80 leading-snug mt-0.5">
              {st.flow.map((p) => CAPTIONS[p]).join('  ·  ')}
            </p>
          </div>
        </div>
        <FlowStrip lit={st.flow} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4">
        {/* Explanation */}
        <div className="space-y-2.5 min-w-0">
          <p className="text-sm text-slate-200 leading-relaxed">{fillKnobNames(st.what, theme)}</p>
          <p className="text-xs text-sky-200 flex items-start gap-1.5">
            <Ear className="w-4 h-4 shrink-0 text-sky-300" />
            <span>
              <b>Listen for:</b> {st.listen}
            </span>
          </p>
          {st.scope && (
            <p className="text-xs text-emerald-200 flex items-start gap-1.5 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25" data-testid="learn-scope-tip">
              <Activity className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>{st.scope}</span>
            </p>
          )}
          {st.extra === 'waves' && (
            <div>
              {/* A plain legend (no boxes), so it doesn't read as buttons */}
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 select-none" aria-label="The four wave shapes">
                {WAVES.map((w) => (
                  <div key={w.type} className="flex items-center gap-2 min-w-0">
                    <WaveformIcon type={w.type as any} size={22} className="w-5 h-5 shrink-0 text-slate-300" />
                    <div className="min-w-0 leading-tight">
                      <dt className="text-xs font-bold text-slate-200 font-mono">{w.name}</dt>
                      <dd className="text-[11px] text-slate-400">{w.desc}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {(st.extra === 'ampEnv' || st.extra === 'filterEnv') && (
            <div className="p-2 rounded-lg bg-black/50 border border-white/10 max-w-md">
              <span className="text-[11px] font-mono text-amber-300 font-bold block mb-1 uppercase tracking-wide">
                {st.extra === 'ampEnv' ? 'Your Amp EG' : 'Your Filter EG'}
              </span>
              <AdsrVisualizer
                attack={st.extra === 'ampEnv' ? params.ampAttack : params.modAttack}
                decay={st.extra === 'ampEnv' ? params.ampDecay : params.modDecay}
                sustain={st.extra === 'ampEnv' ? params.ampSustain : params.modSustain}
                release={st.extra === 'ampEnv' ? params.ampRelease : params.modRelease}
                height={84}
                theme="diagram"
                engine={engine}
              />
            </div>
          )}
        </div>

        {/* Missions */}
        <div ref={missionsRef} className="p-3 rounded-lg bg-black/40 border border-white/10 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider font-mono">Try it</span>
            <button
              type="button"
              onClick={showOnSynth}
              className="text-[11px] font-mono text-amber-200/90 hover:text-amber-100 underline underline-offset-2 decoration-amber-400/50 flex items-center gap-1"
            >
              Find it on the synth <ArrowDown className="w-3 h-3" />
            </button>
          </div>
          <ol className="space-y-1.5">
            {st.missions.map((m, i) => {
              const isDone = i < md;
              const isCurrent = i === md;
              return (
                <li key={i} className={`flex items-start gap-2 text-xs ${isDone ? 'text-emerald-300' : isCurrent ? 'text-slate-100' : 'text-slate-400'}`}>
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-amber-400' : 'text-slate-600'}`} />
                  )}
                  <span>
                    {fillKnobNames(m.text, theme)}
                    {isCurrent && (right || aheadIdx > -1) && (
                      <span className={`block mt-0.5 text-[11px] font-mono ${right ? 'text-emerald-300' : 'text-amber-200'}`}>
                        {right
                          ? '✓ Set. Now press Listen or play a key.'
                          : `That's the setting for mission ${aheadIdx + 1}. Do this one first.`}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-2 mt-auto">
            <button
              type="button"
              onClick={active ? listen : undefined}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all ${
                right ? 'bg-slate-100 hover:bg-white text-slate-950 animate-pulse' : 'bg-slate-100 hover:bg-white text-slate-950'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              {active && isPlaying ? 'Playing…' : 'Listen'}
            </button>
            <span className="text-[11px] font-mono text-slate-400">{statusText}</span>
            {!complete && !allDone && (
              <button
                type="button"
                onClick={skipStep}
                title="Move on without finishing. This step stays not done, and you can come back to it."
                className="ml-auto text-[11px] font-mono text-slate-400 hover:text-slate-200 underline underline-offset-2 decoration-white/20"
              >
                Skip this step
              </button>
            )}
          </div>
        </div>
      </div>
      </div>
    );
  };

  return (
    <div ref={cardRef} id="mode-learn-overlay" className="rounded-xl bg-[#0f141c] p-4 border border-white/15 shadow-2xl text-slate-100">
      {renderStep(stepIdx)}

      {/* Mission strip: pinned under the header while the student is down at the synth */}
      <div
        className={`fixed inset-x-0 z-40 px-3 sm:px-4 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
          stripShown ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0 pointer-events-none'
        }`}
        style={{ top: headerBottom }}
        aria-hidden={!stripShown}
        inert={!stripShown}
        data-testid="learn-mission-strip"
      >
        <div ref={stripRef} className="max-w-7xl mx-auto mt-1.5 rounded-lg border border-white/20 bg-slate-950/95 backdrop-blur-md shadow-[0_6px_18px_rgba(0,0,0,0.5)] px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <button
            type="button"
            onClick={() => scrollUnderHeader(cardRef.current)}
            title="Back up to the lesson"
            className="flex items-center gap-2 shrink-0 text-left rounded hover:bg-white/5 -m-1 p-1"
          >
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-950 font-bold text-xs">{stepIdx + 1}</span>
            <span className="text-xs font-bold text-white leading-tight">
              {step.title}
              <span className="block text-[11px] font-mono font-normal text-amber-200/80">
                Lesson <ArrowUp className="inline w-3 h-3 -mt-0.5" />
              </span>
            </span>
          </button>

          <span className="flex-1 min-w-[12rem] flex items-start gap-2 text-sm leading-snug">
            {stepComplete ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
            ) : (
              <Circle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
            )}
            <span className={stepComplete ? 'text-emerald-200' : 'text-slate-100'}>
              {stepComplete ? 'Step done!' : fillKnobNames(current.text, theme)}
              <span className="ml-2 text-[11px] font-mono text-slate-400 whitespace-nowrap">
                {Math.min(missionsDone + (stepComplete ? 0 : 1), step.missions.length)} of {step.missions.length}
              </span>
            </span>
          </span>

          <span className="flex items-center gap-2 shrink-0">
            {!stepComplete && right && <span className="hidden md:inline text-[11px] font-mono text-emerald-300">Settings look right!</span>}
            <button
              type="button"
              onClick={listen}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all ${
                stepComplete
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15'
                  : right
                  ? 'bg-slate-100 hover:bg-white text-slate-950 animate-pulse'
                  : 'bg-slate-100 hover:bg-white text-slate-950'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              {isPlaying ? 'Playing…' : 'Listen'}
            </button>
            {canNext && (
              <button
                type="button"
                onClick={goNext}
                className="px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 bg-slate-100 hover:bg-white text-slate-950"
              >
                {isLast ? 'Finish' : 'Next Step'} <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </span>
        </div>
      </div>

      {/* Jump to any step you've reached: numbers plus short topic names */}
      <div className="flex flex-wrap items-center gap-1 mt-3 pt-2 border-t border-white/10" role="group" aria-label="Learn steps">
        {LEARN_STEPS.map((st, i) => {
          const complete = done[i] >= st.missions.length;
          const current = i === stepIdx;
          return (
            <button
              key={i}
              type="button"
              disabled={!reachable(i)}
              onClick={() => goTo(i)}
              title={`${i + 1}. ${st.title}${reachable(i) ? '' : ' (finish or skip the earlier steps first)'}`}
              aria-current={current ? 'step' : undefined}
              className={`px-1.5 py-0.5 rounded text-[11px] font-mono leading-4 border flex items-center gap-1 transition-colors disabled:cursor-not-allowed disabled:text-slate-400 disabled:border-dashed disabled:border-white/15 disabled:bg-transparent ${
                current
                  ? 'bg-slate-200 text-slate-950 border-white font-bold'
                  : complete
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/20'
                  : 'bg-black/30 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {reachable(i) ? (
                <span className={current ? '' : complete ? 'text-emerald-300' : 'text-slate-400'}>
                  {complete && !current ? '✓' : skipped[i] && !current ? '–' : i + 1}
                </span>
              ) : (
                <Lock className="w-3 h-3" aria-label="Locked" />
              )}
              {SHORT_TITLES[i] ?? st.title}
            </button>
          );
        })}
        {allDone && onOpenGuide && (
          <span className="ml-auto flex gap-1">
            {(
              [
                ['soundtrap', 'Soundtrap', "Soundtrap's synth"],
                ['retro', 'Retro Synth', "Logic's Retro Synth"],
              ] as const
            ).map(([id, short, long]) => (
              <button
                key={id}
                type="button"
                onClick={() => onOpenGuide(id)}
                title={`Optional extra for later: ${long}, explained with what you learned here`}
                className="px-1.5 py-0.5 rounded text-[11px] font-mono leading-4 border border-sky-400/30 text-sky-200/80 hover:bg-sky-500/10 flex items-center gap-1"
              >
                <Compass className="w-3 h-3" /> Extra: {short}
              </button>
            ))}
          </span>
        )}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between mt-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => goTo(stepIdx - 1)}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none text-slate-300 flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            onClick={() => loadStep(stepIdx)}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1"
            title="Put this step's starting sound back on the synth"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset sound
          </button>
        </div>


        <button
          type="button"
          disabled={!canNext}
          onClick={goNext}
          className={`px-4 py-1.5 rounded font-bold flex items-center gap-1 transition-all ${
            canNext ? 'bg-slate-100 hover:bg-white text-slate-950' : 'bg-slate-800 text-slate-400 cursor-not-allowed'
          }`}
        >
          <span>{isLast ? 'Finish' : 'Next Step'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

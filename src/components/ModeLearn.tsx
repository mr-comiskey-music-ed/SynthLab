import React, { useEffect, useId, useRef, useState } from 'react';
import { ThemeMode, SynthParams } from '../types';
import { SubtractiveEngine } from '../audio/synthEngine';
import { AdsrVisualizer } from './AdsrVisualizer';
import { useLessonScroll, MissionBox, MissionState, MissionStrip, StepChips, StepNav } from './LessonParts';
import { WaveformIcon } from './WaveformIcons';
import { LEARN_STEPS, LEARN_BASE, FlowPart, fillKnobNames } from '../utils/learnSteps';
import { playPhrase } from '../utils/playback';
import { learnProgress } from '../utils/learnProgress';
import { RotateCcw, Ear, Trophy, ArrowRight, Activity, Compass } from 'lucide-react';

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

  const lesson = useLessonScroll(stepIdx, finished);

  /** Bring the glowing synth section into view, below the mission strip. */
  const showOnSynth = () => {
    const ids: Record<string, [string, string]> = {
      vco: ['minilogue-vco-section', 'module-oscillators'],
      filter: ['minilogue-vcf-section', 'module-filter'],
      envelope: ['minilogue-eg-section', 'module-envelopes'],
      lfo: ['minilogue-lfo-section', 'module-lfo-master'],
    };
    const [modern, vintage] = ids[step.section];
    lesson.showBelowStrip(document.getElementById(theme === 'studio-retro' ? vintage : modern));
  };

  const goTo = (idx: number) => {
    if (idx < 0 || idx >= LEARN_STEPS.length) return;
    setFinished(false);
    setStepIdx(idx);
    loadStep(idx);
    lesson.backToTop();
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
  const missions: MissionState = {
    texts: step.missions.map((m) => fillKnobNames(m.text, theme)),
    done: missionsDone,
    right,
    ahead: aheadIdx,
    isPlaying,
    onListen: listen,
  };

  const renderStep = (i: number) => {
    const st = LEARN_STEPS[i];
    const complete = done[i] >= st.missions.length;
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
        <MissionBox lesson={lesson} missions={missions} heading="Try it" headingClass="text-slate-300" onFindOnSynth={showOnSynth}>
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
        </MissionBox>
      </div>
      </div>
    );
  };

  return (
    <div ref={lesson.cardRef} id="mode-learn-overlay" className="rounded-xl bg-[#0f141c] p-4 border border-white/15 shadow-2xl text-slate-100">
      {renderStep(stepIdx)}

      <MissionStrip
        lesson={lesson}
        missions={missions}
        stepNumber={stepIdx + 1}
        title={step.title}
        canNext={canNext}
        nextLabel={isLast ? 'Finish' : 'Next Step'}
        onNext={goNext}
        testId="learn-mission-strip"
      />

      <StepChips
        label="Learn steps"
        steps={LEARN_STEPS.map((st, i) => ({
          title: st.title,
          short: SHORT_TITLES[i] ?? st.title,
          complete: done[i] >= st.missions.length,
          skipped: skipped[i],
        }))}
        current={stepIdx}
        reachable={reachable}
        lockedHint="finish or skip the earlier steps first"
        onGo={goTo}
      >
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
      </StepChips>

      <StepNav
        onBack={stepIdx > 0 ? () => goTo(stepIdx - 1) : null}
        onReset={() => loadStep(stepIdx)}
        resetTitle="Put this step's starting sound back on the synth"
        canNext={canNext}
        nextLabel={isLast ? 'Finish' : 'Next Step'}
        onNext={goNext}
      />
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { SubtractiveEngine } from '../audio/synthEngine';
import { playPhrase, PHRASES } from '../utils/playback';
import { useLessonScroll, MissionBox, MissionState, MissionStrip, StepChips, StepNav } from './LessonParts';
import { GuideProgress, GuideStartingPoint, GuideStep, NameRow } from '../utils/guides';
import { RotateCcw, Ear, Trophy, ArrowRight, BookOpen, Compass, Play } from 'lucide-react';

/** Everything that makes one synth guide (Soundtrap, Retro Synth) different; the screen itself is shared. */
export interface GuideDef<P> {
  /** For ids and labels: 'soundtrap' | 'retro'. */
  id: string;
  /** "Soundtrap guide", shown above each step. */
  label: string;
  /** "the Soundtrap synth", for the banner. */
  synthName: string;
  /** Where students will use it: "Soundtrap", "Logic". */
  appName: string;
  base: P;
  steps: GuideStep<P>[];
  nameMap: NameRow[];
  /** Column heading for the other synth's names in step 1. */
  theirsHeading: string;
  startingPoints: GuideStartingPoint<P>[];
  progress: GuideProgress;
  /** One caption per signal-path part. */
  captions: Record<string, string>;
  /** The signal-path diagram, with the step's parts lit. */
  Flow: React.FC<{ lit: string[] }>;
  /** A small read-only copy of the panel, for the Settings to try. */
  Mini: React.FC<{ patch: P }>;
  complete: { title: string; blurb: string };
}

interface ModeGuideProps<P> {
  guide: GuideDef<P>;
  engine: SubtractiveEngine;
  patch: P;
  onLoadPatch: (p: P) => void;
  onHighlight: (sections: string[]) => void;
  onGoToChallenges: () => void;
  onBackToLearn: () => void;
}

/** Clear signpost: this is an extra, and the Challenges are where students go next. */
const ExtraBanner: React.FC<{ synthName: string; appName: string; onGoToChallenges: () => void; onBackToLearn: () => void }> = ({
  synthName,
  appName,
  onGoToChallenges,
  onBackToLearn,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 px-3 py-2 rounded-lg bg-sky-500/10 border border-sky-400/30 text-xs">
    <span className="flex items-start gap-1.5 text-sky-100">
      <Compass className="w-4 h-4 shrink-0 text-sky-300 mt-px" />
      <span>
        <b>Extra guide: {synthName}.</b> Use it when you start making sounds in {appName}. It isn’t part of the main path: after
        Learn, your next stop is the <b>Challenges</b>.
      </span>
    </span>
    <span className="flex gap-1.5 shrink-0">
      <button type="button" onClick={onBackToLearn} className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 flex items-center gap-1">
        <BookOpen className="w-3.5 h-3.5" /> Learn
      </button>
      <button type="button" onClick={onGoToChallenges} className="px-2.5 py-1 rounded bg-slate-100 hover:bg-white text-slate-950 font-bold flex items-center gap-1">
        Challenges <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </span>
  </div>
);

export function ModeGuide<P>({ guide, engine, patch, onLoadPatch, onHighlight, onGoToChallenges, onBackToLearn }: ModeGuideProps<P>) {
  const { steps, progress, base, Flow, Mini } = guide;
  const [stepIdx, setStepIdx] = useState(progress.step);
  const [done, setDone] = useState<number[]>(progress.done);
  const [finished, setFinished] = useState(progress.finished);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingPoint, setPlayingPoint] = useState<number | null>(null);
  const step = steps[stepIdx];
  const stepComplete = done[stepIdx] >= step.missions.length;

  const patchRef = useRef(patch);
  patchRef.current = patch;
  const stateRef = useRef({ stepIdx, done, finished });
  stateRef.current = { stepIdx, done, finished };

  useEffect(() => {
    progress.step = stepIdx;
    progress.done = done;
    progress.finished = finished;
  }, [progress, stepIdx, done, finished]);

  const loadStep = (idx: number) => onLoadPatch({ ...base, ...steps[idx].start });

  useEffect(() => {
    if (!progress.started) {
      progress.started = true;
      loadStep(stepIdx);
    }
    return () => onHighlight([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    onHighlight(finished ? [] : step.sections);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx, finished]);

  // Same rule as Learn: a mission counts once its settings are right AND a note is heard with them.
  const lastAdvanceRef = useRef(0);
  useEffect(() => {
    return engine.subscribeEnvelope((isHeld) => {
      if (!isHeld || performance.now() - lastAdvanceRef.current < 400) return;
      const { stepIdx: i, done: d, finished: f } = stateRef.current;
      if (f) return;
      const m = steps[i].missions[d[i]];
      if (!m || !m.check(patchRef.current)) return;
      lastAdvanceRef.current = performance.now();
      setDone((prev) => prev.map((n, j) => (j === i ? Math.min(steps[i].missions.length, n + 1) : n)));
    });
  }, [engine, steps]);

  const lesson = useLessonScroll(stepIdx, finished);
  /** Bring the first glowing section of the practice synth into view, below the strip. */
  const showOnSynth = () => {
    const rack = document.getElementById('synth-hardware-rack');
    const lit = step.sections.map((id) => rack?.querySelector(`[data-section="${id}"]`)).find(Boolean) ?? rack;
    lesson.showBelowStrip(lit ?? null);
  };

  const goTo = (idx: number) => {
    if (idx < 0 || idx >= steps.length) return;
    setFinished(false);
    setStepIdx(idx);
    loadStep(idx);
    lesson.backToTop();
  };

  const listen = async () => {
    setIsPlaying(true);
    await playPhrase(engine, step.phrase, { onDone: () => setIsPlaying(false) });
  };

  const tryPoint = async (i: number) => {
    const sp = guide.startingPoints[i];
    onLoadPatch({ ...base, ...sp.patch });
    setPlayingPoint(i);
    // Let the new settings land before the first note.
    setTimeout(() => {
      const shift = sp.transpose ?? 0;
      const notes = PHRASES[sp.phrase].notes.map((n) => (shift ? { ...n, note: Tone.Frequency(n.note).transpose(shift).toNote() } : n));
      playPhrase(engine, notes, { onDone: () => setPlayingPoint((cur) => (cur === i ? null : cur)) });
    }, 60);
  };

  const firstUnfinished = done.findIndex((n, i) => n < steps[i].missions.length);
  const allDone = firstUnfinished === -1;
  const reachable = (i: number) => allDone || i <= firstUnfinished;
  const panelId = `mode-${guide.id}-panel`;

  if (finished) {
    return (
      <div id={panelId} className="rounded-xl bg-[#0f141c] p-4 border border-white/15 shadow-2xl text-slate-100 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-mono tracking-widest text-sky-300 uppercase font-bold">{guide.label} complete</span>
            <h2 className="text-lg font-bold text-white">{guide.complete.title}</h2>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">{guide.complete.blurb}</p>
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

        <div className="border-t border-white/10 pt-3">
          <span className="text-[11px] font-mono tracking-widest text-amber-300 uppercase font-bold">Settings to try</span>
          <p className="text-xs text-slate-300 mb-2 max-w-3xl">
            Five starting points. Hear one here, copy the settings into {guide.appName}, then change things until it sounds like <i>yours</i>.
            A starting point is a place to begin, not the finished sound.
          </p>
          <div className="flex flex-col gap-2">
            {guide.startingPoints.map((sp, i) => (
              <div key={sp.name} className="rounded-lg bg-black/40 border border-white/10 p-2.5 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white leading-tight">{sp.name}</h3>
                    <p className="text-[11px] text-slate-400 leading-snug">{sp.what}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => tryPoint(i)}
                    className="shrink-0 px-2 py-1 rounded bg-slate-100 hover:bg-white text-slate-950 text-[11px] font-bold flex items-center gap-1"
                    title="Put these settings on the practice synth below and play them"
                  >
                    <Play className="w-3 h-3" /> {playingPoint === i ? 'Playing…' : 'Hear it'}
                  </button>
                </div>
                <Mini patch={{ ...base, ...sp.patch }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const cur = step.missions[done[stepIdx]];
  const right = cur ? cur.check(patch) : false;
  const isLast = stepIdx === steps.length - 1;
  const canNext = stepComplete || allDone;
  const goNext = () => (isLast ? setFinished(true) : goTo(stepIdx + 1));
  // A later mission's setting is right but this one isn't: say so, so it doesn't look like a silent fail.
  const aheadIdx = cur && !right ? step.missions.findIndex((m, k) => k > done[stepIdx] && m.check(patch)) : -1;
  const missions: MissionState = {
    texts: step.missions.map((m) => m.text),
    done: done[stepIdx],
    right,
    ahead: aheadIdx,
    isPlaying,
    onListen: listen,
  };

  // Only the current step is drawn, so the card fits it (as in Learn).
  const renderStep = (i: number) => {
    const st = steps[i];
    return (
      <div key={i} className="min-w-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-950 font-bold text-sm shrink-0">{i + 1}</span>
            <div>
              <span className="text-[11px] font-mono tracking-widest text-sky-300 uppercase font-bold">
                {guide.label} · Step {i + 1} of {steps.length}
              </span>
              <h2 className="text-lg font-bold text-white leading-tight">{st.title}</h2>
              <p className="text-[11px] font-mono text-sky-200/80 leading-snug mt-0.5">{st.flow.map((p) => guide.captions[p]).join('  ·  ')}</p>
            </div>
          </div>
          <Flow lit={st.flow} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4">
          <div className="space-y-2.5 min-w-0">
            <p className="text-sm text-slate-200 leading-relaxed">{st.what}</p>
            <p className="text-xs text-sky-200 flex items-start gap-1.5">
              <Ear className="w-4 h-4 shrink-0 text-sky-300" />
              <span>
                <b>Listen for:</b> {st.listen}
              </span>
            </p>
            {st.extra === 'names' && (
              <div className="rounded-lg border border-white/10 overflow-hidden text-[11px]">
                <div className="grid grid-cols-2 bg-white/5 font-mono font-bold uppercase tracking-wider text-[11px] text-slate-400">
                  <span className="px-2 py-1">In SynthLab</span>
                  <span className="px-2 py-1">{guide.theirsHeading}</span>
                </div>
                {guide.nameMap.map((r) => (
                  <div key={r.synthlab + r.theirs} className="grid grid-cols-2 border-t border-white/5">
                    <span className="px-2 py-1 text-slate-300">{r.synthlab}</span>
                    <span className="px-2 py-1 text-white">
                      {r.theirs}
                      {r.note && <span className="block text-[11px] text-slate-400">{r.note}</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <MissionBox
            lesson={lesson}
            missions={missions}
            heading="Try it on the practice synth"
            headingClass="text-amber-300"
            onFindOnSynth={showOnSynth}
          />
        </div>
      </div>
    );
  };

  return (
    <div ref={lesson.cardRef} id={panelId} className="rounded-xl bg-[#0f141c] p-4 border border-white/15 shadow-2xl text-slate-100">
      <ExtraBanner synthName={guide.synthName} appName={guide.appName} onGoToChallenges={onGoToChallenges} onBackToLearn={onBackToLearn} />
      {renderStep(stepIdx)}

      <MissionStrip
        lesson={lesson}
        missions={missions}
        stepNumber={stepIdx + 1}
        title={step.title}
        canNext={canNext}
        nextLabel={isLast ? 'Finish' : 'Next Step'}
        onNext={goNext}
        testId="guide-mission-strip"
      />

      <StepChips
        label={`${guide.label} steps`}
        steps={steps.map((st, i) => ({ title: st.title, short: st.short, complete: done[i] >= st.missions.length }))}
        current={stepIdx}
        reachable={reachable}
        lockedHint="finish the earlier steps first"
        onGo={goTo}
      />

      <StepNav
        onBack={stepIdx > 0 ? () => goTo(stepIdx - 1) : null}
        onReset={() => loadStep(stepIdx)}
        resetTitle="Put this step's starting sound back on the practice synth"
        canNext={canNext}
        nextLabel={isLast ? 'Finish' : 'Next Step'}
        onNext={goNext}
      />
    </div>
  );
}

import { TicketNav } from './TicketNav';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { SynthParams, ThemeMode, BriefWork } from '../types';
import { SubtractiveEngine } from '../audio/synthEngine';
import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS, BLIND_TEST_CHALLENGES } from '../utils/presets';
import { scorePatch, nextPatchHint, AspectResult } from '../utils/patchScore';
import { doctorNearMiss, MATCH_SCORE, CLOSE_SCORE } from '../utils/nearMiss';
import { playPhrase, stopPhrase } from '../utils/playback';
import { PatchParamList } from './PatchParamList';
import { ModeBriefs } from './ModeBriefs';
import { ModeMyPresets } from './ModeMyPresets';
import { ExtraTag } from './ExtraTag';
import { PhraseButtons, PLAY_LABEL } from './PhraseButtons';
import { QuestComplete } from './QuestComplete';
import { ALL_TASKS, DESIGN_REQUIRED, PATCH_GRADE_NOTE, PATCH_MIN_CHANGES, gradedTaskIds, questNeed, taskInfo, type TaskCategory } from '../utils/taskCatalog';
import { checkFix } from '../utils/doctorCheck';
import { significantChanges } from '../utils/significance';
import { questSession, useKeepDraft } from '../utils/questSession';
import { openClueFor, revealPatch, useHelpUsed } from '../utils/helpUsed';
import {
  Volume2,
  Stethoscope,
  Target,
  Ear,
  CheckCircle,
  Check,
  AlertCircle,
  Trophy,
  RotateCcw,
  ArrowRight,
  Lightbulb,
  Eye,
  Palette,
  Lock,
  Library,
} from 'lucide-react';

export const HINTS_PER_PATCH = 4;
/** Tries before a student may reveal a Patch Master answer. */
export const TRIES_BEFORE_REVEAL = 3;
/** Points a Synth Doctor fix loses for each clue opened. */
export const DOCTOR_CLUE_COST = 5;

export type Category = 'blind' | 'doctor' | 'matcher' | 'design' | 'mine';

interface FinishedTask {
  taskId: string;
  taskTitle: string;
  score: number;
  tries?: number;
}
const NO_TASKS: FinishedTask[] = [];

interface ModeChallengesProps {
  engine: SubtractiveEngine;
  params: SynthParams;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  onLoadParams: (newParams: SynthParams) => void;
  onRecordScore?: (taskId: string, title: string, score: number) => void;
  /** Everything finished so far, including work restored from a code. Drives the checkmarks. */
  completedTasks?: FinishedTask[];
  briefWork: Record<string, BriefWork>;
  onSaveBrief: (briefId: string, work: BriefWork) => void;
  onGoToPlayground?: () => void;
  onGoToReport?: () => void;
  /** Task IDs the teacher picked (empty or missing = every quest counts). */
  assignedTasks?: string[];
  /** Tells the app which quest is open (Ear Training hides the synth). */
  onCategoryChange?: (c: Category) => void;
  /** The assignment bar asks for a quest (n changes on every click, so the same quest can be asked twice). */
  openCategory?: { cat: Category; n: number };
  /** The quest open last time (coming back to Challenges goes back there, if it's assigned). */
  lastCategory?: Category;
}

/** Quests in Challenges-tab order, with the task category each one grades. */
export const QUEST_ORDER: { id: Category; category: TaskCategory; short: string }[] = [
  { id: 'blind', category: 'Blind Ear Test', short: 'Ear Training' },
  { id: 'doctor', category: 'Synth Doctor', short: 'Synth Doctor' },
  { id: 'mine', category: 'My Presets', short: 'My Presets' },
  { id: 'design', category: 'Sound Design', short: 'Sound Design' },
  { id: 'matcher', category: 'Patch Matcher', short: 'Patch Master' },
];

/** The quests an assignment link picked, in order (every quest when nothing was picked). */
export function assignedQuests(assignedTasks?: string[]): Category[] {
  const graded = gradedTaskIds(assignedTasks);
  return QUEST_ORDER.filter((q) => graded.some((id) => taskInfo(id)?.category === q.category)).map((q) => q.id);
}

/** Swap "Tone A" and "Tone B" in an explanation when the two sides were shuffled. */
const swapToneLetters = (text: string) =>
  text.replace(/Tone A/g, '\u0000').replace(/Tone B/g, 'Tone A').replace(/\u0000/g, 'Tone B');

const gapColor = (gap: number) => (gap < 0.2 ? 'bg-emerald-400' : gap < 0.5 ? 'bg-amber-400' : 'bg-rose-400');
const gapWord = (gap: number) => (gap < 0.2 ? 'close' : gap < 0.5 ? 'getting there' : 'far off');

export const ModeChallenges: React.FC<ModeChallengesProps> = ({
  engine,
  params,
  onLoadParams,
  onRecordScore,
  completedTasks = NO_TASKS,
  briefWork,
  onSaveBrief,
  onGoToPlayground,
  onGoToReport,
  assignedTasks,
  onCategoryChange,
  openCategory,
  lastCategory,
}) => {
  // Back to the last quest; an assignment link opens on its first assigned quest, not on Ear Training.
  const [activeCategory, setActiveCategory] = useState<Category>(() => {
    const quests = assignedQuests(assignedTasks);
    if (openCategory) return openCategory.cat;
    return lastCategory && quests.includes(lastCategory) ? lastCategory : quests[0] ?? 'blind';
  });
  useEffect(() => {
    onCategoryChange?.(activeCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);
  // The student's latest patch, for putting back after a reference sound plays.
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const restoreMine = () => paramsRef.current;
  // What's finished comes from the app (not from this screen), so it survives switching tabs and restoring a code.
  const doneById = useMemo(() => new Map(completedTasks.map((t) => [t.taskId, t])), [completedTasks]);

  // An assignment link can pick just some tasks. The rest stay open, marked "extra, not graded".
  const graded = useMemo(() => new Set(gradedTaskIds(assignedTasks)), [assignedTasks]);
  const isExtra = (id: string) => !graded.has(id);
  /** In a list of tasks: the ones that count, or all of them when the assignment skips this quest. */
  const counted = <T extends { id: string }>(list: T[]): T[] => (list.some((t) => graded.has(t.id)) ? list.filter((t) => graded.has(t.id)) : list);
  const firstCounted = (list: { id: string }[]) => list.indexOf(counted(list)[0]);
  /** Where "Next" goes from here: the next one that counts, or -1 after the last. */
  const nextCounted = (list: { id: string }[], from: number) => {
    const ok = counted(list);
    return list.findIndex((t, i) => i > from && ok.includes(t));
  };
  const help = useHelpUsed();

  // ---------------- 1. A/B ear training ----------------
  const [activeBlindIdx, setActiveBlindIdx] = useState(() => questSession.question ?? firstCounted(BLIND_TEST_CHALLENGES));
  if (!questSession.swapped.length) questSession.swapped = BLIND_TEST_CHALLENGES.map(() => Math.random() < 0.5);
  const swapped = questSession.swapped;
  // One answer per question; it can't be changed. Answers made here count at once; earlier ones
  // (restored from a code) are rebuilt from the saved score: 100 = picked the right tone.
  const [localBlind, setLocalBlind] = useState<Record<string, 'A' | 'B'>>({});
  const blindAnswers = useMemo(() => {
    const out: Record<string, 'A' | 'B'> = {};
    BLIND_TEST_CHALLENGES.forEach((q, i) => {
      const rec = doneById.get(q.id);
      if (!rec) return;
      const right: 'A' | 'B' = swapped[i] ? (q.correctOption === 'A' ? 'B' : 'A') : q.correctOption;
      out[q.id] = rec.score >= 100 ? right : right === 'A' ? 'B' : 'A';
    });
    return { ...out, ...localBlind };
  }, [doneById, swapped, localBlind]);
  const currentBlind = BLIND_TEST_CHALLENGES[activeBlindIdx];
  const isSwapped = swapped[activeBlindIdx];
  const shown = (side: 'A' | 'B') => (isSwapped ? (side === 'A' ? currentBlind.optionB : currentBlind.optionA) : side === 'A' ? currentBlind.optionA : currentBlind.optionB);
  const correctShown: 'A' | 'B' = isSwapped ? (currentBlind.correctOption === 'A' ? 'B' : 'A') : currentBlind.correctOption;
  const blindAnswer = blindAnswers[currentBlind.id];
  const blindCorrectCount = BLIND_TEST_CHALLENGES.filter((q, i) => {
    const a = blindAnswers[q.id];
    if (!a) return false;
    const c = swapped[i] ? (q.correctOption === 'A' ? 'B' : 'A') : q.correctOption;
    return a === c;
  }).length;
  const blindAnsweredCount = Object.keys(blindAnswers).length;
  const blindDone = counted(BLIND_TEST_CHALLENGES).every((q) => blindAnswers[q.id]);
  const nextBlind = nextCounted(BLIND_TEST_CHALLENGES, activeBlindIdx);

  const handleSelectBlind = (side: 'A' | 'B') => {
    if (blindAnswer) return;
    const isCorrect = side === correctShown;
    setLocalBlind((prev) => ({ ...prev, [currentBlind.id]: side }));
    if (isCorrect) confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    onRecordScore?.(currentBlind.id, `Blind Ear Test: ${currentBlind.question}`, isCorrect ? 100 : 0);
  };

  const playBlind = (side: 'A' | 'B') => {
    const opt = shown(side);
    playPhrase(engine, currentBlind.phrase, { params: opt.params, restore: restoreMine });
  };

  // ---------------- 2. Synth Doctor ----------------
  const [activeTicketIdx, setActiveTicketIdx] = useState(() => questSession.ticket ?? firstCounted(SYNTH_DOCTOR_TICKETS));
  const [ticketStatus, setTicketStatus] = useState<'idle' | 'fixed' | 'fixed-another-way' | 'close' | 'silent' | 'failed'>('idle');
  const isFixedNow = ticketStatus === 'fixed' || ticketStatus === 'fixed-another-way';
  const [nearMiss, setNearMiss] = useState<'further' | 'back' | null>(null);
  const fixedTickets = useMemo(() => {
    const out: Record<string, number> = {};
    for (const t of SYNTH_DOCTOR_TICKETS) {
      const rec = doneById.get(t.id);
      if (rec) out[t.id] = rec.score;
    }
    return out;
  }, [doneById]);
  const currentTicket = SYNTH_DOCTOR_TICKETS[activeTicketIdx];
  const cluesOpen = help.clues[currentTicket.id] ?? 0;
  const ticketsDone = counted(SYNTH_DOCTOR_TICKETS).every((t) => fixedTickets[t.id] !== undefined);
  const nextTicket = nextCounted(SYNTH_DOCTOR_TICKETS, activeTicketIdx);

  const handleLoadTicket = (idx: number) => {
    setActiveTicketIdx(idx);
    onLoadParams({ ...SYNTH_DOCTOR_TICKETS[idx].brokenParams });
    setTicketStatus('idle');
  };

  // "Not fixed yet" / "So close!" describe the last Submit; once anything changes, they're stale.
  useEffect(() => {
    setTicketStatus((s) => (s === 'fixed' || s === 'fixed-another-way' ? s : 'idle'));
  }, [params]);

  const openClue = () => {
    if (!isFixedNow) setTicketStatus('idle');
    openClueFor(currentTicket.id);
  };

  const handleSubmitFix = () => {
    const t = currentTicket;
    const outcome = checkFix(t, params);
    if (outcome === 'fixed' || outcome === 'fixed-another-way') {
      setTicketStatus(outcome);
      const score = 100 - DOCTOR_CLUE_COST * cluesOpen;
      if (fixedTickets[t.id] === undefined) {
        onRecordScore?.(t.id, `Synth Doctor: #${t.ticketNumber} ${t.title}`, score);
      }
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
    } else if (outcome === 'silent') {
      setTicketStatus('silent');
    } else {
      // Right control, just not far enough? Say so instead of a flat "not fixed".
      const near = doctorNearMiss(t, params);
      setNearMiss(near);
      setTicketStatus(near ? 'close' : 'failed');
    }
  };

  // ---------------- 3. Patch Master ----------------
  const [activePatchIdx, setActivePatchIdx] = useState(() => questSession.patch ?? firstCounted(PATCH_MATCHER_CHALLENGES));
  // Pressed Test Match without really changing anything yet: how many settings were changed.
  const [notATry, setNotATry] = useState<number | null>(null);
  useEffect(() => setNotATry(null), [params]);
  const [lastResult, setLastResult] = useState<{ patchId: string; score: number; aspects: AspectResult[] } | null>(null);
  const [hintsByPatch, setHintsByPatch] = useState(questSession.patchHints);
  const [noMoreHints, setNoMoreHints] = useState<string | null>(null);
  const triesByPatch = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of PATCH_MATCHER_CHALLENGES) {
      const rec = doneById.get(p.id);
      if (rec) out[p.id] = rec.tries ?? 1;
    }
    return out;
  }, [doneById]);
  const bestByPatch = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of PATCH_MATCHER_CHALLENGES) {
      const rec = doneById.get(p.id);
      if (rec) out[p.id] = rec.score;
    }
    return out;
  }, [doneById]);
  const currentPatch = PATCH_MATCHER_CHALLENGES[activePatchIdx];
  const currentHints = hintsByPatch[currentPatch.id] ?? [];
  const hintsLeft = HINTS_PER_PATCH - currentHints.length;
  const tries = triesByPatch[currentPatch.id] ?? 0;
  const isRevealed = help.revealed.includes(currentPatch.id);
  const result = lastResult?.patchId === currentPatch.id ? lastResult : null;

  // Each patch keeps the student's work-in-progress while they look at another one.
  const work = questSession.patchWork;
  useKeepDraft(activeCategory === 'matcher' ? currentPatch.id : null, params, (id, p) => {
    work[id] = p;
  });
  // Remember where they were, so another tab and back lands on the same question, ticket or patch.
  useEffect(() => {
    questSession.question = activeBlindIdx;
    questSession.ticket = activeTicketIdx;
    questSession.patch = activePatchIdx;
    questSession.patchHints = hintsByPatch;
  }, [activeBlindIdx, activeTicketIdx, activePatchIdx, hintsByPatch]);
  const loadPatch = (idx: number) => {
    const p = PATCH_MATCHER_CHALLENGES[idx];
    onLoadParams({ ...(work[p.id] ?? p.startParams) });
  };
  const choosePatch = (idx: number) => {
    stopPhrase();
    setActivePatchIdx(idx);
    setNoMoreHints(null);
    loadPatch(idx);
  };
  const restartPatch = () => {
    onLoadParams({ ...currentPatch.startParams });
    setNoMoreHints(null);
  };
  const countedPatches = counted(PATCH_MATCHER_CHALLENGES);
  const allPatchesTried = countedPatches.every((p) => bestByPatch[p.id] !== undefined);
  const nextPatch = nextCounted(PATCH_MATCHER_CHALLENGES, activePatchIdx);

  const handleHint = () => {
    if (hintsLeft <= 0) return;
    const next = nextPatchHint(params, currentPatch, currentHints.map((h) => h.key));
    if (!next) {
      setNoMoreHints(currentPatch.id);
      return;
    }
    setNoMoreHints(null);
    setHintsByPatch((prev) => ({ ...prev, [currentPatch.id]: [...currentHints, next] }));
  };

  const handleTestMatch = () => {
    const { score, aspects } = scorePatch(params, currentPatch);
    // The starting sound already scores something, so a try only counts once the student has really changed it.
    const changes = significantChanges(params, currentPatch.startParams).length;
    if (changes < PATCH_MIN_CHANGES && score < MATCH_SCORE) {
      setLastResult(null);
      setNotATry(changes);
      return;
    }
    setNotATry(null);
    setLastResult({ patchId: currentPatch.id, score, aspects });
    if (score >= MATCH_SCORE) confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    // After the answer is revealed, matching it no longer counts.
    if (!isRevealed) onRecordScore?.(currentPatch.id, `Patch Matcher: ${currentPatch.title}`, score);
  };

  const playReference = () =>
    playPhrase(engine, currentPatch.phrase, {
      params: currentPatch.targetParams,
      restore: restoreMine,
    });
  const playMine = () => {
    engine.applyParams(params);
    playPhrase(engine, currentPatch.phrase);
  };

  const matchFeedback = (score: number, aspects: AspectResult[]) => {
    if (score >= MATCH_SCORE) return 'Superb ear! That’s a close match.';
    if (score >= CLOSE_SCORE) {
      // Name the part that is costing the most points, so the last few points are easy to find.
      const worst = [...aspects].sort((a, b) => b.weight * b.gap - a.weight * a.gap)[0];
      const left = MATCH_SCORE - score;
      return `So close! Just ${left} more point${left === 1 ? '' : 's'} to a match.${worst ? ` The biggest gap left is ${worst.label.toLowerCase()}.` : ''}`;
    }
    return score >= 55
      ? 'Good progress. Check the bars below to see which parts are still off.'
      : 'Keep going. Listen to the reference again and focus on the parts marked “far off.”';
  };

  // ---------------- Tabs ----------------
  const tabs: { id: Category; label: string; icon: React.ReactNode; on: string }[] = [
    { id: 'blind', label: '1. A/B Ear Training', icon: <Ear className="w-4 h-4" />, on: 'bg-slate-200 text-slate-950' },
    { id: 'doctor', label: '2. Synth Doctor', icon: <Stethoscope className="w-4 h-4" />, on: 'bg-slate-200 text-slate-950' },
    { id: 'mine', label: '3. My Presets', icon: <Library className="w-4 h-4" />, on: 'bg-slate-200 text-slate-950' },
    { id: 'design', label: '4. Sound Design', icon: <Palette className="w-4 h-4" />, on: 'bg-slate-200 text-slate-950' },
    { id: 'matcher', label: '5. Patch Master', icon: <Target className="w-4 h-4" />, on: 'bg-slate-200 text-slate-950' },
  ];

  // Checkmark (all done) or a count (some done) on each quest tab.
  const tabProgress = useMemo(() => {
    const count = (cat: TaskCategory) => {
      // Only count what this student is graded on (an assignment link can pick a subset).
      const tasks = ALL_TASKS.filter((t) => t.category === cat && graded.has(t.id));
      const total = questNeed(cat, tasks.length);
      return { done: Math.min(total, tasks.filter((t) => doneById.has(t.id) || !!briefWork[t.id]).length), total };
    };
    return {
      blind: count('Blind Ear Test'),
      doctor: count('Synth Doctor'),
      mine: count('My Presets'),
      design: count('Sound Design'),
      matcher: count('Patch Matcher'),
    } as Record<Category, { done: number; total: number }>;
  }, [doneById, briefWork, graded]);

  const selectTab = (id: Category) => {
    stopPhrase();
    setActiveCategory(id);
    if (id === 'doctor') handleLoadTicket(activeTicketIdx);
    if (id === 'matcher') loadPatch(activePatchIdx);
  };

  // Opening straight onto Synth Doctor or Patch Master (an assignment link) loads its sound, as a tab click would.
  useLayoutEffect(() => {
    if (activeCategory === 'doctor') handleLoadTicket(activeTicketIdx);
    if (activeCategory === 'matcher') loadPatch(activePatchIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The assignment bar's chips and Next button open a quest here.
  useEffect(() => {
    if (openCategory && openCategory.cat !== activeCategory) selectTab(openCategory.cat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCategory]);

  // ---------------- Next quest ----------------
  // When a quest is finished, point the student at the next one (skipping any the teacher didn't pick).
  const CATEGORY_TASKS: Record<Category, TaskCategory> = {
    blind: 'Blind Ear Test',
    doctor: 'Synth Doctor',
    mine: 'My Presets',
    design: 'Sound Design',
    matcher: 'Patch Matcher',
  };
  const questIsAssigned = (id: Category) =>
    gradedTaskIds(assignedTasks).some((taskId) => taskInfo(taskId)?.category === CATEGORY_TASKS[id]);
  const nextQuestFor = (from: Category): { label: string; onGo: () => void } | undefined => {
    const start = tabs.findIndex((t) => t.id === from);
    const next = tabs.slice(start + 1).find((t) => questIsAssigned(t.id));
    if (!next) return undefined;
    return {
      label: next.label,
      onGo: () => {
        selectTab(next.id);
        document.getElementById('mode-challenges-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    };
  };

  return (
    <div id="mode-challenges-panel" className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#121419] border border-[#262c37] p-2 shadow-lg">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTab(t.id)}
            title={assignedTasks?.length && !questIsAssigned(t.id) ? 'Not part of this assignment' : undefined}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 ${
              activeCategory === t.id ? t.on : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            } ${assignedTasks?.length && !questIsAssigned(t.id) && activeCategory !== t.id ? 'opacity-40' : ''}`}
          >
            {t.icon}
            {t.label}
            {tabProgress[t.id].total > 0 && tabProgress[t.id].done >= tabProgress[t.id].total ? (
              <CheckCircle className={`w-3.5 h-3.5 ${activeCategory === t.id ? '' : 'text-emerald-400'}`} aria-label="all done" />
            ) : tabProgress[t.id].done > 0 ? (
              <span className="text-[11px] font-semibold opacity-80 normal-case">
                {tabProgress[t.id].done}/{tabProgress[t.id].total}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ---------------- 1. A/B ---------------- */}
      {activeCategory === 'blind' && (
        <div className="rounded-xl bg-[#0f141c] border border-white/15 p-4 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
            <div>
              <span className="text-[11px] font-mono text-cyan-400 uppercase tracking-widest font-bold">
                QUEST 1: A/B EAR TRAINING
              </span>
              {isExtra(currentBlind.id) && <ExtraTag />}
              <h2 className="text-base font-bold text-white mt-1">{currentBlind.question}</h2>
              <p className="text-xs text-slate-400 mt-0.5">Listen to both as many times as you like. You get one answer per question.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex gap-1" aria-label="Questions">
                {BLIND_TEST_CHALLENGES.map((q, i) => {
                  const a = blindAnswers[q.id];
                  const c = swapped[i] ? (q.correctOption === 'A' ? 'B' : 'A') : q.correctOption;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveBlindIdx(i)}
                      title={`Question ${i + 1}${isExtra(q.id) ? ' (extra, not graded)' : ''}`}
                      className={`w-3 h-3 rounded-full ${i === activeBlindIdx ? 'ring-2 ring-slate-200' : ''} ${
                        !a ? 'bg-slate-700' : a === c ? 'bg-emerald-400' : 'bg-rose-400'
                      } ${isExtra(q.id) ? 'opacity-40' : ''}`}
                    />
                  );
                })}
              </div>
              <span className="text-sm font-mono font-bold text-slate-100 whitespace-nowrap">
                Score {blindCorrectCount} <span className="text-slate-500">·</span> Question {activeBlindIdx + 1} of {BLIND_TEST_CHALLENGES.length}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-4">
            {(['A', 'B'] as const).map((side) => (
              <div key={side} className="p-4 rounded-xl bg-black/40 border border-white/10 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => playBlind(side)}
                  className="w-full py-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-white border border-white/15 font-mono font-bold text-sm flex items-center justify-center gap-2 active:scale-95"
                >
                  <Volume2 className="w-5 h-5" />
                  Play Tone {side}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBlind(side)}
                  disabled={!!blindAnswer}
                  className={`w-full py-2 rounded-lg font-mono text-xs font-bold transition-all ${
                    blindAnswer === side
                      ? side === correctShown
                        ? 'bg-emerald-500 text-black'
                        : 'bg-red-500 text-white'
                      : blindAnswer && side === correctShown
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 disabled:opacity-50 disabled:hover:bg-slate-800'
                  }`}
                >
                  {blindAnswer && side === correctShown ? `Tone ${side} is the answer` : `Choose Tone ${side}`}
                </button>
              </div>
            ))}
          </div>

          {blindDone && (
            <QuestComplete
              quest="A/B Ear Training"
              nextQuest={nextQuestFor('blind')}
              tone="cyan"
              summary={`${blindCorrectCount} of ${blindAnsweredCount} correct. ${
                blindCorrectCount >= blindAnsweredCount * 0.8
                  ? 'Your ears are getting sharp!'
                  : blindCorrectCount >= blindAnsweredCount * 0.5
                  ? 'Good listening. Replay the ones you missed: the two tones stay here to compare.'
                  : 'These are hard to hear at first. Replay the ones you missed and read what to listen for.'
              }`}
              onGoToPlayground={onGoToPlayground}
              onGoToReport={onGoToReport}
            />
          )}

          {blindAnswer && (
            <div className="p-3 rounded-lg bg-black/60 border border-white/15 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {blindAnswer === correctShown ? (
                  <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                )}
                <div className="text-xs text-slate-200">
                  <span className="font-bold mr-1">{blindAnswer === correctShown ? 'Correct!' : `Not quite. It was Tone ${correctShown}.`}</span>
                  {isSwapped ? swapToneLetters(currentBlind.explanation) : currentBlind.explanation}
                </div>
              </div>
              {nextBlind >= 0 && (
                <button
                  type="button"
                  onClick={() => setActiveBlindIdx(nextBlind)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-mono font-bold text-xs flex items-center gap-1 active:scale-95 flex-shrink-0"
                >
                  Next <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------------- 2. Synth Doctor ---------------- */}
      {activeCategory === 'doctor' && (
        <div className="rounded-xl bg-[#0f141c] border border-white/15 p-4 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
            <div>
              <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-widest font-bold">QUEST 2: SYNTH DOCTOR</span>
              {isExtra(currentTicket.id) && <ExtraTag />}
              <h2 className="text-base font-bold text-white">
                Ticket #{currentTicket.ticketNumber}: {currentTicket.title}
              </h2>
            </div>
            <TicketNav
              noun="Ticket"
              count={SYNTH_DOCTOR_TICKETS.length}
              index={activeTicketIdx}
              onPick={handleLoadTicket}
              isDone={(i) => fixedTickets[SYNTH_DOCTOR_TICKETS[i].id] !== undefined}
              itemTitle={(i) => `#${SYNTH_DOCTOR_TICKETS[i].ticketNumber} ${SYNTH_DOCTOR_TICKETS[i].title}`}
              doneLabel="fixed"
              isExtra={(i) => isExtra(SYNTH_DOCTOR_TICKETS[i].id)}
            />
          </div>

          <div className="p-3 rounded-lg bg-black/40 border border-red-500/20 mb-3">
            <span className="text-[11px] font-mono text-red-400 uppercase font-bold block mb-1">The client says:</span>
            <p className="text-sm text-slate-200 italic">“{currentTicket.clientComplaint}”</p>
            <p className="text-xs text-slate-400 mt-2">
              Press <b className="text-slate-300">{PLAY_LABEL}</b> (or play the keys) to hear the problem, <b className="text-slate-300">Loop</b> it to keep it playing while you turn knobs, then
              Submit Fix. Each clue costs {DOCTOR_CLUE_COST} points on this ticket.
            </p>
          </div>

          <div className="p-3 rounded-lg bg-black/30 border border-white/10 mb-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-300 font-mono font-semibold flex items-center gap-1">
                <Lightbulb className="w-3.5 h-3.5" /> Clues
              </span>
              {cluesOpen < 2 && fixedTickets[currentTicket.id] === undefined && (
                <button
                  type="button"
                  onClick={openClue}
                  className="px-2.5 py-1 rounded-full bg-amber-400/90 hover:bg-amber-300 text-black text-[11px] font-mono font-bold"
                  title={`Each clue costs ${DOCTOR_CLUE_COST} points on this ticket`}
                >
                  {cluesOpen === 0 ? 'Clue 1: where to look' : 'Clue 2: which control'} (−{DOCTOR_CLUE_COST})
                </button>
              )}
              {cluesOpen === 0 && <span className="text-[11px] text-slate-500">Solve it without clues for full points.</span>}
            </div>
            {cluesOpen >= 1 && <p className="text-xs text-slate-200"><b className="text-amber-300 font-mono">1.</b> {currentTicket.sectionClue}</p>}
            {cluesOpen >= 2 && <p className="text-xs text-slate-200"><b className="text-amber-300 font-mono">2.</b> {currentTicket.diagnosticClue}</p>}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 mb-3">
            <PhraseButtons
              engine={engine}
              params={params}
              phrase={currentTicket.phrase}
              accent="emerald"
              className="mr-auto"
              playTitle="Plays your current patch, so you can hear the problem, and later the fix"
            />
            <button
              type="button"
              onClick={() => handleLoadTicket(activeTicketIdx)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono flex items-center gap-1 border border-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload Broken Patch
            </button>
            <button
              type="button"
              onClick={handleSubmitFix}
              className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-bold font-mono text-xs uppercase flex items-center gap-1.5 active:scale-95"
            >
              <CheckCircle className="w-4 h-4" />
              Submit Fix
            </button>
          </div>

          {ticketStatus !== 'idle' && (
            <div
              className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                isFixedNow
                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                  : ticketStatus === 'close' || ticketStatus === 'silent'
                  ? 'bg-amber-950/60 border-amber-400/60 text-amber-100'
                  : 'bg-red-950/60 border-red-500/50 text-red-200'
              }`}
            >
              <div className="flex items-center gap-3">
                {isFixedNow ? (
                  <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                ) : (
                  <AlertCircle className={`w-5 h-5 flex-shrink-0 ${ticketStatus === 'close' || ticketStatus === 'silent' ? 'text-amber-300' : 'text-red-400'}`} />
                )}
                <div className="text-xs leading-relaxed">
                  {ticketStatus === 'silent'
                    ? 'The problem is gone, but so is the sound! The client still needs to hear the synth. Bring the sound back, then submit again.'
                    : isFixedNow
                    ? `${(ticketStatus === 'fixed-another-way' && currentTicket.altExplanation) || currentTicket.fixExplanation} (${fixedTickets[currentTicket.id] ?? 100} points)`
                    : ticketStatus === 'close'
                    ? nearMiss === 'back'
                      ? 'So close! You\u2019re on the right control, but just past the fix. Ease it back a little and submit again.'
                      : 'So close! You\u2019re on the right control, just not far enough yet. Nudge it a little further and submit again.'
                    : cluesOpen < 2
                    ? 'Not fixed yet. Play some notes and listen again, or open a clue.'
                    : 'Not fixed yet. Re-read clue 2 and try that control again.'}
                </div>
              </div>
              {isFixedNow && nextTicket >= 0 && (
                <button
                  type="button"
                  onClick={() => handleLoadTicket(nextTicket)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-mono font-bold text-xs uppercase flex items-center gap-1 flex-shrink-0"
                >
                  Next <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {ticketsDone && (
            <QuestComplete
              quest="Synth Doctor"
              nextQuest={nextQuestFor('doctor')}
              tone="emerald"
              summary={`All ${counted(SYNTH_DOCTOR_TICKETS).length} tickets fixed. The clinic is officially closed for the day!`}
              onGoToPlayground={onGoToPlayground}
              onGoToReport={onGoToReport}
            />
          )}
          {isFixedNow && nextTicket < 0 && !ticketsDone && (
              <p className="mt-2 text-xs text-amber-200">
                That was the last ticket, but you skipped some. Open the ticket menu above to go back and fix the rest.
              </p>
            )}
        </div>
      )}

      {/* ---------------- 3. Patch Master ---------------- */}
      {activeCategory === 'matcher' && (
        <div className="rounded-xl bg-[#0f141c] border border-white/15 p-4 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
            <div>
              <span className="text-[11px] font-mono text-amber-400 uppercase tracking-widest font-bold">
                QUEST 5: PATCH MASTER
                <span className="ml-2 normal-case tracking-normal text-sky-300 font-normal">· {PATCH_GRADE_NOTE}</span>
              </span>
              {isExtra(currentPatch.id) && <ExtraTag />}
              <h2 className="text-base font-bold text-white flex flex-wrap items-center gap-2">
                <span>{currentPatch.title}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono">{currentPatch.difficulty}</span>
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={hintsLeft <= 0 || isRevealed}
                  title={hintsLeft > 0 ? `A clue about a setting that is still off right now (${hintsLeft} of ${HINTS_PER_PATCH} left)` : 'No hints left for this patch. Trust your ears!'}
                  className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold flex items-center gap-1 ${
                    hintsLeft > 0 && !isRevealed
                      ? 'bg-yellow-300 hover:bg-yellow-200 text-black'
                      : 'bg-slate-800 text-slate-500 border border-white/10 cursor-not-allowed'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {hintsLeft > 0 ? `Hint (${hintsLeft} left)` : 'No hints left'}
                </button>
              </h2>
            </div>
            <TicketNav
              noun="Patch"
              count={PATCH_MATCHER_CHALLENGES.length}
              index={activePatchIdx}
              onPick={choosePatch}
              isDone={(i) => bestByPatch[PATCH_MATCHER_CHALLENGES[i].id] !== undefined}
              itemTitle={(i) => {
                const p = PATCH_MATCHER_CHALLENGES[i];
                return bestByPatch[p.id] !== undefined ? `${p.title}: best so far ${bestByPatch[p.id]}%` : p.title;
              }}
              doneLabel="tried"
              isExtra={(i) => isExtra(PATCH_MATCHER_CHALLENGES[i].id)}
            />
          </div>

          {(currentHints.length > 0 || noMoreHints === currentPatch.id) && (
            <div className="mb-3 p-3 rounded-lg bg-yellow-300/10 border border-yellow-300/50 text-xs text-yellow-100 space-y-1.5">
              {currentHints.map((h, i) => (
                <div key={h.key} className="flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-yellow-300 shrink-0 mt-0.5" />
                  <span>
                    <b className="text-yellow-300 font-mono">Hint {i + 1}: </b>
                    {h.text}
                  </span>
                </div>
              ))}
              {noMoreHints === currentPatch.id && (
                <div className="flex items-start gap-2 text-yellow-200/80">
                  <Lightbulb className="w-4 h-4 text-yellow-300/60 shrink-0 mt-0.5" />
                  <span>You're already close on the main settings. No hint used: fine-tune by ear!</span>
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-slate-300 mb-4">{currentPatch.description}</p>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-black/40 border border-white/10 mb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={playReference}
                className="px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white border border-white/15 font-bold font-mono text-xs flex items-center gap-2 active:scale-95"
              >
                <Volume2 className="w-4 h-4" />
                Play the Target
              </button>
              <button
                type="button"
                onClick={playMine}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs flex items-center gap-2 border border-white/10 active:scale-95"
              >
                <Volume2 className="w-4 h-4 text-amber-400" />
                Play My Synth
              </button>
            </div>
            <div className="flex items-center gap-2">
              {tries > 0 && <span className="text-[11px] font-mono text-slate-400">{tries} {tries === 1 ? 'try' : 'tries'} · best {bestByPatch[currentPatch.id]}%</span>}
              <button
                type="button"
                onClick={restartPatch}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-xs flex items-center gap-1.5 border border-white/10"
                title="Put the synth back to this patch's starting point"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restart patch
              </button>
              <button
                type="button"
                onClick={handleTestMatch}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-bold font-mono text-xs uppercase flex items-center gap-2 active:scale-95"
              >
                <Trophy className="w-4 h-4" />
                Test Match
              </button>
            </div>
          </div>

          {notATry !== null && (
            <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-400/60 text-amber-100 text-xs flex items-center gap-3" role="status">
              <AlertCircle className="w-5 h-5 text-amber-300 flex-shrink-0" />
              <span>
                {notATry === 0 ? 'This is still the starting sound, so it doesn’t count as a try yet.' : 'Only one setting has really changed, so this doesn’t count as a try yet.'} Play the
                target, change at least {PATCH_MIN_CHANGES} things you can hear, then test again.
              </span>
            </div>
          )}

          {result && (
            <div className="p-3 rounded-lg bg-black/60 border border-white/15 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-center shrink-0">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">Match</span>
                  <span className={`text-2xl font-mono font-bold ${result.score >= MATCH_SCORE ? 'text-emerald-400' : result.score >= CLOSE_SCORE ? 'text-amber-300' : result.score >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                    {result.score}%
                  </span>
                </div>
                <div className="text-xs text-slate-200">
                  {matchFeedback(result.score, result.aspects)}
                  {isRevealed && <span className="block text-slate-400 mt-0.5">This one doesn’t count, because you’ve seen the answer. Your best score stays {bestByPatch[currentPatch.id] ?? 0}%.</span>}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                {[...result.aspects]
                  .sort((a, b) => b.weight - a.weight)
                  .map((a) => (
                    <div key={a.aspect} className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="w-40 shrink-0 text-slate-300 truncate">{a.label}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full ${gapColor(a.gap)}`} style={{ width: `${Math.max(6, Math.round((1 - a.gap) * 100))}%` }} />
                      </div>
                      <span className="w-20 shrink-0 text-right text-slate-400">{gapWord(a.gap)}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tries > 0 && nextPatch >= 0 && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => choosePatch(nextPatch)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-mono font-bold text-xs uppercase flex items-center gap-1.5 active:scale-95"
              >
                Next patch <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {allPatchesTried && (
            <QuestComplete
              quest="Patch Master"
              nextQuest={nextQuestFor('matcher')}
              tone="amber"
              summary={`You tried all ${countedPatches.length} patches and matched ${countedPatches.filter((p) => bestByPatch[p.id] >= MATCH_SCORE).length} of them (${MATCH_SCORE}% or better).`}
              onGoToPlayground={onGoToPlayground}
              onGoToReport={onGoToReport}
            />
          )}

          {tries >= TRIES_BEFORE_REVEAL && !isRevealed && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Stuck? You can see the answer. Your best score so far ({bestByPatch[currentPatch.id]}%) stays, but new tries won't count.
              </span>
              <button
                type="button"
                onClick={() => revealPatch(currentPatch.id)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 font-mono font-bold text-slate-200 flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" /> Reveal the answer
              </button>
            </div>
          )}

          {isRevealed && (
            <div className="mt-3 p-3 rounded-lg bg-sky-950/40 border border-sky-500/40 space-y-2">
              <div className="text-xs text-sky-200">
                <b>The target patch.</b> {currentPatch.hint} Highlighted settings are the ones different from yours.
              </div>
              <PatchParamList params={currentPatch.targetParams} compareTo={params} />
              <button
                type="button"
                onClick={() => onLoadParams({ ...currentPatch.targetParams })}
                className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 font-mono font-bold text-[11px]"
              >
                Load it on the synth to study it
              </button>
            </div>
          )}
        </div>
      )}

      {/* ---------------- 4. Sound Design ---------------- */}
      {activeCategory === 'design' && (
        <ModeBriefs
          engine={engine}
          params={params}
          briefWork={briefWork}
          onSaveBrief={onSaveBrief}
          onLoadParams={onLoadParams}
          onGoToPlayground={onGoToPlayground}
          onGoToReport={onGoToReport}
          isExtra={isExtra}
          needed={questNeed('Sound Design', ALL_TASKS.filter((t) => t.category === 'Sound Design' && graded.has(t.id)).length) || DESIGN_REQUIRED}
          nextQuest={nextQuestFor('design')}
        />
      )}

      {/* ---------------- 5. My Presets ---------------- */}
      {activeCategory === 'mine' && (
        <ModeMyPresets
          engine={engine}
          params={params}
          saved={briefWork}
          onSave={onSaveBrief}
          onLoadParams={onLoadParams}
          onGoToPlayground={onGoToPlayground}
          onGoToReport={onGoToReport}
          isExtra={isExtra}
          nextQuest={nextQuestFor('mine')}
        />
      )}

    </div>
  );
};

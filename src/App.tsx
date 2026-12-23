import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  SynthParams,
  ThemeMode,
  AppMode,
  Preset,
  StudentSubmission,
  BriefWork,
  PhraseId,
} from './types';
import { SubtractiveEngine } from './audio/synthEngine';
import { DEFAULT_SYNTH_PARAMS, INITIAL_PRESETS } from './utils/presets';
import { decodeSubmission, decodePatch, DecodedSubmission } from './utils/submissionCodec';
import { restoreLearnSteps, restoreLearnDone, learnDoneSnapshot } from './utils/learnProgress';
import { type WorkSnapshot, hasWork, loadSaved, mergeTasks, writeSaved } from './utils/autosave';
import { SaveIndicator, RestorePrompt, UndoFreshBar, type SaveStatus } from './components/AutosaveUI';
import { hasProgress, progressSignature } from './utils/progressGuard';
import { parseBatch, BatchParseResult } from './utils/batchGrading';
import { cleanTaskList, isPatchMaster, taskTitle } from './utils/taskCatalog';
import { briefInfo } from './utils/briefs';
import { helpUsed, restoreHelp } from './utils/helpUsed';
import { PHRASES, playPhrase, setHomePatch, stopPhrase } from './utils/playback';
import { BatchGradeModal } from './components/BatchGradeModal';
import { BatchReviewBar } from './components/BatchReviewBar';
import { StudioRetroView } from './components/StudioRetroView';
import { MinilogueView } from './components/MinilogueView';
import { Keyboard } from './components/Keyboard';
import { ModeLearn } from './components/ModeLearn';
import { ModePlayground } from './components/ModePlayground';
import { ModeChallenges, type Category } from './components/ModeChallenges';
import { AssignmentBar } from './components/AssignmentBar';
import { ModeTeacher, SharedReport } from './components/ModeTeacher';
import { ModeGuide } from './components/ModeGuide';
import { SOUNDTRAP_GUIDE } from './components/SoundtrapGuide';
import { RETRO_GUIDE } from './components/RetroGuide';
import { SoundtrapView } from './components/SoundtrapView';
import { RetroView } from './components/RetroView';
import {
  SoundtrapPatch,
  GUIDE_BASE,
  toSynthParams as stToParams,
  toExtras as stToExtras,
  restoreSoundtrapSteps,
  restoreSoundtrapDone,
  soundtrapDoneSnapshot,
} from './utils/soundtrap';
import {
  RetroPatch,
  RETRO_BASE,
  toSynthParams as rsToParams,
  toExtras as rsToExtras,
  restoreRetroSteps,
  restoreRetroDone,
  retroDoneSnapshot,
} from './utils/retroSynth';
import { SynthLabLogo } from './components/SynthLabLogo';
import {
  BookOpen,
  Gamepad2,
  Trophy,
  GraduationCap,
  Sparkles,
  Volume2,
  VolumeX,
  RefreshCw,
  Palette,
  Sliders,
  Share2,
  Download,
  Info,
  ShieldCheck,
  AlertTriangle,
  X,
} from 'lucide-react';

/** The four Modern Synth section colors (oscillators, filter, envelope, LFO) as a thin bar. */
const SectionBar = () => (
  <div className="flex gap-[3px] h-[3px]" aria-hidden="true">
    <i className="flex-1 rounded-full bg-[#f59e0b]" />
    <i className="flex-1 rounded-full bg-[#ef4444]" />
    <i className="flex-1 rounded-full bg-[#10b981]" />
    <i className="flex-1 rounded-full bg-[#3b82f6]" />
  </div>
);

/**
 * The main synth has no master volume knob, so its output stays at the default level. A patch from an
 * older code or link might carry another volume (even 0), which would leave a quiet or silent synth with
 * no way to fix it. (The guides set their own volume from their own panels.)
 */
const mainVolume = (p: SynthParams): SynthParams => ({ ...p, masterVolume: DEFAULT_SYNTH_PARAMS.masterVolume });

export default function App() {
  // Progress guard: warns before the page closes if work isn't in a code yet.
  const savedSigRef = useRef<string>('');
  const [restoredName, setRestoredName] = useState<string>('');
  const [theme, setTheme] = useState<ThemeMode>('hardware-bench');
  const [activeMode, setActiveMode] = useState<AppMode>('learn');
  const [params, setParams] = useState<SynthParams>(DEFAULT_SYNTH_PARAMS);
  const [audioStarted, setAudioStarted] = useState<boolean>(false);
  const [completedTasks, setCompletedTasks] = useState<StudentSubmission['completedTasks']>([]);
  // Sound Design Brief patches (kept in memory only; they travel in the submission code).
  const [briefWork, setBriefWork] = useState<Record<string, BriefWork>>({});
  const [highlightSection, setHighlightSection] = useState<string | null>(null);
  const [sharedReport, setSharedReport] = useState<SharedReport | null>(null);
  // The optional synth guides (Soundtrap, Retro Synth): each practice panel has its own settings, translated for the engine.
  const [stPatch, setStPatch] = useState<SoundtrapPatch>(GUIDE_BASE);
  const [rsPatch, setRsPatch] = useState<RetroPatch>(RETRO_BASE);
  const [guideHighlight, setGuideHighlight] = useState<string[]>([]);
  const isGuide = activeMode === 'soundtrap' || activeMode === 'retro';

  // Batch grading (kept in memory only; nothing is stored)
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [batchResult, setBatchResult] = useState<BatchParseResult | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  // Ear Training and the Grade Report don't use the synth, so it's tucked away there (with a "Show synth" button).
  const [challengeCategory, setChallengeCategory] = useState<Category>('blind');
  const [questRequest, setQuestRequest] = useState<{ cat: Category; n: number } | undefined>(undefined);
  // A quest the step bar asked for is done with once it is on screen.
  useEffect(() => {
    if (questRequest && challengeCategory === questRequest.cat) setQuestRequest(undefined);
  }, [challengeCategory, questRequest]);
  const [showRackAnyway, setShowRackAnyway] = useState(false);
  const [review, setReview] = useState<{ order: number[]; pos: number } | null>(null);
  const rackTucked =
    !showRackAnyway && !review && (activeMode === 'teacher' || (activeMode === 'challenges' && challengeCategory === 'blind'));
  // Leaving the screen tucks the synth away again next time.
  useEffect(() => setShowRackAnyway(false), [activeMode, challengeCategory]);
  const [savedParams, setSavedParams] = useState<SynthParams | null>(null);

  // URL query params tracking
  const [assignmentCode, setAssignmentCode] = useState<string>('SYNTH_LAB_01');
  const [assignedTasks, setAssignedTasks] = useState<string[]>([]);
  // The assignment link made Learn a required first step (`&learn=1`).
  const [learnAssigned, setLearnAssigned] = useState(false);
  // The page was opened with an assignment link, which wins over one remembered from last time.
  const fromLinkRef = useRef(false);
  const hasAssignment = assignedTasks.length > 0 || learnAssigned;
  /** Bring back the assignment that saved work (or a code) was made for, unless a link has already set one. */
  const restoreAssignment = (a: WorkSnapshot['assignment']) => {
    if (!a || fromLinkRef.current || hasAssignment || (!a.tasks.length && !a.learn)) return;
    setAssignmentCode(a.name);
    setAssignedTasks(a.tasks);
    setLearnAssigned(!!a.learn);
  };
  const handleClearAssignment = () => {
    setAssignmentCode('SYNTH_LAB_01');
    setAssignedTasks([]);
    setLearnAssigned(false);
  };

  // Engine ref singleton
  const engineRef = useRef<SubtractiveEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = SubtractiveEngine.getInstance(DEFAULT_SYNTH_PARAMS);
  }
  const engine = engineRef.current;
  // The current patch, for putting it back after a preview plays a different one.
  const paramsRef = useRef(params);
  paramsRef.current = params;
  // Counts whole-patch loads, to tell whether a screen has just put its own patch on the synth.
  const patchLoadsRef = useRef(0);
  const loadsAtGuideRef = useRef(0);
  // Changing tabs stops whatever phrase is playing (before the new screen starts anything of its own).
  useLayoutEffect(() => {
    setHomePatch(() => paramsRef.current);
    stopPhrase();
  }, [activeMode]);

  // A guide panel's extra hardware (HPF, Sub-Osc, Chorus, two LFOs...) is only on while that guide is open.
  const stPatchRef = useRef(stPatch);
  stPatchRef.current = stPatch;
  const rsPatchRef = useRef(rsPatch);
  rsPatchRef.current = rsPatch;
  // Leaving a guide puts back the patch the student had before they opened it.
  const beforeGuideRef = useRef<SynthParams | null>(null);
  useEffect(() => {
    if (activeMode === 'soundtrap' || activeMode === 'retro') {
      if (!beforeGuideRef.current) {
        beforeGuideRef.current = paramsRef.current;
        loadsAtGuideRef.current = patchLoadsRef.current;
      }
      if (activeMode === 'soundtrap') {
        loadGuideParams(stToParams(stPatchRef.current));
        engine.setExtras(stToExtras(stPatchRef.current));
      } else {
        loadGuideParams(rsToParams(rsPatchRef.current));
        engine.setExtras(rsToExtras(rsPatchRef.current));
      }
    } else {
      engine.setExtras({});
      if (beforeGuideRef.current) {
        // A challenge that just opened with its own patch (a ticket, a brief...) keeps it.
        const challengeLoaded = activeMode === 'challenges' && patchLoadsRef.current !== loadsAtGuideRef.current;
        if (!challengeLoaded) loadParams(beforeGuideRef.current);
        beforeGuideRef.current = null;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMode]);

  // Initialize from URL params (e.g. shared patch, teacher assignment, shared report)
  useEffect(() => {
    const handleReportParam = async (reportParam: string) => {
      if (!reportParam) return;
      const decoded = await decodeSubmission(reportParam);
      setSharedReport({ code: reportParam, decoded });
      setActiveMode('teacher');
    };

    const handleAssignmentParam = (assignParam: string, tasksParam?: string, learn?: boolean) => {
      fromLinkRef.current = true;
      if (assignParam) setAssignmentCode(assignParam);
      if (tasksParam) {
        setAssignedTasks(cleanTaskList(tasksParam.split(',')));
        setActiveMode('challenges');
      }
      // Learn assigned: it's the first step, so the link opens there.
      if (learn) {
        setLearnAssigned(true);
        setActiveMode('learn');
      }
    };

    // Links can carry a patch, report, guide or assignment.
    const query = new URLSearchParams(window.location.search);
    const patchData = query.get('patch');
    if (patchData) {
      decodePatch(patchData).then((decoded) => {
        if (!decoded) {
          console.error('Failed to read patch from URL');
          return;
        }
        const fixed = mainVolume(decoded);
        setParams(fixed);
        engine.applyParams(fixed);
        setActiveMode('playground');
      });
    }

    const reportParam = query.get('report');
    if (reportParam) {
      handleReportParam(reportParam);
    }

    // A teacher's link straight to one of the optional synth guides.
    const guide = query.get('guide');
    if (guide === 'soundtrap' || guide === 'retro') setActiveMode(guide);

    // (A link without a name still assigns its tasks: the builder leaves the name out when none is typed.)
    const assignParam = query.get('assignment');
    if (assignParam || query.get('tasks') || query.get('learn') === '1') {
      handleAssignmentParam(assignParam || '', query.get('tasks') || undefined, query.get('learn') === '1');
    }
  }, [engine]);

  // Audio start on first user click anywhere
  const audioStartingRef = useRef(false);
  const handleUserGesture = async () => {
    if (!audioStarted && !audioStartingRef.current) {
      audioStartingRef.current = true;
      await engine.startAudioContext();
      setAudioStarted(true);
    }
  };

  // Param update dispatcher
  const handleParamChange = (key: keyof SynthParams, val: any) => {
    const updated = { [key]: val };
    setParams((prev) => ({ ...prev, ...updated }));
    engine.applyParams(updated);
  };

  const handleLoadPreset = (preset: Preset) => {
    const fixed = mainVolume(preset.params);
    setParams(fixed);
    engine.applyParams(fixed);
  };

  const loadParams = (next: SynthParams) => {
    patchLoadsRef.current++;
    const fixed = mainVolume(next);
    setParams(fixed);
    engine.applyParams(fixed);
  };
  /** The guides' panels set their own volume (Soundtrap's Gain, Retro's Volume), so theirs isn't pinned. */
  const loadGuideParams = (next: SynthParams) => {
    setParams({ ...next });
    engine.applyParams(next);
  };

  /** Set a whole guide practice panel (a guide step's starting sound or a starting point). */
  const loadStPatch = (next: SoundtrapPatch) => {
    stPatchRef.current = next; // so quick changes in a row build on each other
    setStPatch(next);
    loadGuideParams(stToParams(next));
    engine.setExtras(stToExtras(next));
  };
  const handleStChange = (change: Partial<SoundtrapPatch>) => loadStPatch({ ...stPatchRef.current, ...change });
  const loadRsPatch = (next: RetroPatch) => {
    rsPatchRef.current = next;
    setRsPatch(next);
    loadGuideParams(rsToParams(next));
    engine.setExtras(rsToExtras(next));
  };
  const handleRsChange = (change: Partial<RetroPatch>) => loadRsPatch({ ...rsPatchRef.current, ...change });

  // ---------- Batch grading review: step through students' patches ----------
  const handleGradeBatch = async () => {
    setIsGrading(true);
    setBatchResult(await parseBatch(batchText));
    setIsGrading(false);
  };
  const showReviewAt = (order: number[], pos: number) => {
    const entry = batchResult?.entries[order[pos]];
    if (!entry) return;
    if (entry.patchParams) loadParams(entry.patchParams);
    setReview({ order, pos });
    // Bring the synth into view so the student's knob settings are visible.
    requestAnimationFrame(() =>
      document.getElementById('synth-hardware-rack')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };
  const handleStartReview = (order: number[], start: number) => {
    if (!review) setSavedParams(params); // remember the teacher's own patch
    setIsBatchOpen(false);
    showReviewAt(order, start);
  };
  const handleExitReview = () => {
    if (savedParams) loadParams(savedParams);
    setSavedParams(null);
    setReview(null);
  };
  const reviewEntry = review && batchResult ? batchResult.entries[review.order[review.pos]] : null;

  const handleSaveBrief = (taskId: string, work: BriefWork) => {
    setBriefWork((prev) => ({ ...prev, [taskId]: work }));
    handleRecordTaskScore(taskId, taskTitle(taskId), 100);
  };

  /** Hear a student's saved sound in its musical context, then put the synth back. */
  const handlePlayBrief = (taskId: string, savedParams: SynthParams, phrase?: PhraseId) => {
    const id = phrase ?? briefInfo(taskId)?.phrase ?? 'leadLine';
    playPhrase(engine, PHRASES[id].notes, { params: mainVolume(savedParams), restore: () => paramsRef.current });
  };

  const handleRecordTaskScore = (taskId: string, taskTitle: string, score: number) => {
    setCompletedTasks((prev) => {
      const old = prev.find((t) => t.taskId === taskId);
      const filtered = prev.filter((t) => t.taskId !== taskId);
      if (isPatchMaster(taskId)) {
        // Patch Master: keep the best match (it sets half the grade) and count every try.
        return [
          ...filtered,
          { taskId, taskTitle, score: Math.max(score, old?.score ?? 0), tries: (old?.tries ?? 0) + 1 },
        ];
      }
      return [...filtered, { taskId, taskTitle, score }];
    });
  };

  // Latest progress (read by autosave and, if saving ever fails, the leave warning).
  const assignment = hasAssignment ? { name: assignmentCode, tasks: assignedTasks, ...(learnAssigned ? { learn: true } : {}) } : undefined;
  const progressRef = useRef({ completedTasks, briefWork, assignment });
  progressRef.current = { completedTasks, briefWork, assignment };

  /** Called when the student makes a code: what's on screen is now safely in it. */
  const handleCodeSaved = () => {
    const { completedTasks: t, briefWork: b } = progressRef.current;
    savedSigRef.current = progressSignature(t, b);
  };

  // ---------- Autosave (kept in this browser only; see utils/autosave.ts) ----------
  // If an earlier session was saved, ask before doing anything. Autosave stays off until the
  // student answers, so a fresh empty session can never overwrite their saved work.
  const [restoreOffer, setRestoreOffer] = useState(() => loadSaved());
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const lastSavedJsonRef = useRef<string>('');
  const autosaveOn = restoreOffer === null;

  const saveNow = () => {
    const { completedTasks: t, briefWork: b, assignment } = progressRef.current;
    const snap: WorkSnapshot = { tasks: t, briefs: b, learnDone: learnDoneSnapshot(),
      soundtrapDone: soundtrapDoneSnapshot(),
      retroDone: retroDoneSnapshot(),
      help: helpUsed(),
      assignment,
    };
    if (!hasWork(snap)) return; // never overwrite a good save with an empty session
    const json = JSON.stringify(snap);
    if (json === lastSavedJsonRef.current) return; // nothing new since the last save
    if (writeSaved(snap)) {
      lastSavedJsonRef.current = json;
      setSaveStatus('saved');
      setSavedAt(Date.now());
    } else {
      setSaveStatus('failed');
    }
  };
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;

  // Learn progress isn't React state, so check for changes every couple of seconds (cheap),
  // and save right away when the tab is hidden or closed.
  useEffect(() => {
    if (!autosaveOn) return;
    const flush = () => saveNowRef.current();
    const timer = window.setInterval(flush, 2000);
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autosaveOn]);

  // Leave warning: with autosave working, closing the tab is safe, so only warn when the browser
  // can't save and the work isn't in a code yet. (Browsers show their own generic wording.)
  useEffect(() => {
    if (saveStatus !== 'failed') return;
    const warn = (e: BeforeUnloadEvent) => {
      const { completedTasks: t, briefWork: b } = progressRef.current;
      if (hasProgress(t, b) && progressSignature(t, b) !== savedSigRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus]);

  /** Bring back the work saved in this browser, keeping anything newer already done in this visit. */
  const handleRestoreSaved = (wholeSite = false) => {
    if (!restoreOffer) return;
    const saved = restoreOffer.snapshot;
    setCompletedTasks(mergeTasks(completedTasks, saved.tasks));
    setBriefWork({ ...saved.briefs, ...briefWork });
    restoreLearnDone(saved.learnDone);
    restoreSoundtrapDone(saved.soundtrapDone);
    restoreRetroDone(saved.retroDone);
    restoreHelp(saved.help);
    if (!wholeSite) restoreAssignment(saved.assignment);
    setSavedAt(restoreOffer.savedAt);
    setSaveStatus('saved');
    setRestoreOffer(null);
  };

  // Start Fresh keeps the old save in the browser until this visit's first save replaces it,
  // so a mis-click can be undone (see the Undo bar below the header).
  const [setAside, setSetAside] = useState<typeof restoreOffer>(null);
  const handleStartFresh = () => {
    lastSavedJsonRef.current = '';
    setSetAside(restoreOffer);
    setRestoreOffer(null);
  };
  const handleUndoFresh = () => {
    if (!setAside) return;
    setRestoreOffer(setAside);
    setSetAside(null);
  };
  // Once new work is saved over it, the old save is gone and Undo goes away.
  useEffect(() => {
    if (setAside && saveStatus === 'saved' && savedAt && savedAt > setAside.savedAt) setSetAside(null);
  }, [setAside, saveStatus, savedAt]);

  /** Bring a student's earlier work back from their code, keeping anything newer they've already done here. */
  const handleRestore = (d: DecodedSubmission): string => {
    const s = d.submission;
    const tasks = mergeTasks(completedTasks, s.completedTasks);
    const briefs = { ...(s.briefs ?? {}), ...briefWork };
    setCompletedTasks(tasks);
    setBriefWork(briefs);
    if (s.learn) restoreLearnSteps(s.learn.done, s.learn.steps);
    if (s.soundtrap) restoreSoundtrapSteps(s.soundtrap.done);
    if (s.retro) restoreRetroSteps(s.retro.done);
    restoreHelp(s.help);
    restoreAssignment({ name: s.assignmentCode, tasks: s.assignedTasks ?? [], learn: s.learnAssigned });
    if (d.patchParams) loadParams(d.patchParams);
    setRestoredName(s.studentName);
    // If nothing was added on top of the code, there is nothing unsaved.
    const sameAsCode =
      progressSignature(tasks, briefs) === progressSignature(s.completedTasks, s.briefs ?? {});
    if (sameAsCode) savedSigRef.current = progressSignature(tasks, briefs);
    const sounds = Object.keys(s.briefs ?? {}).length;
    const when = s.timestamp ? ` made ${new Date(s.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '';
    return (
      `Restored ${s.completedTasks.length} finished task${s.completedTasks.length === 1 ? '' : 's'}` +
      (sounds ? `, ${sounds} saved sound${sounds === 1 ? '' : 's'}` : '') +
      (s.learn ? `, and Learn ${s.learn.done}/${s.learn.total}` : '') +
      (s.soundtrap?.done ? ` (plus the Soundtrap guide ${s.soundtrap.done}/${s.soundtrap.total})` : '') +
      (s.retro?.done ? ` (plus the Retro Synth guide ${s.retro.done}/${s.retro.total})` : '') +
      ` from the code${when}. Anything you did after that code is not included.`
    );
  };

  return (
    <div
      onClick={handleUserGesture}
      className={`min-h-screen transition-colors ${
        theme === 'hardware-bench' ? 'bg-[#0f1318]' : 'bg-[#0a0c10]'
      } text-slate-100 flex flex-col justify-between`}
    >
      {restoreOffer && (
        <RestorePrompt saved={restoreOffer} assignment={fromLinkRef.current ? undefined : restoreOffer.snapshot.assignment?.name} onRestore={() => handleRestoreSaved()} onRestoreWholeSite={() => handleRestoreSaved(true)} onStartFresh={handleStartFresh} />
      )}
      {setAside && !restoreOffer && (
        <UndoFreshBar onUndo={handleUndoFresh} onDismiss={() => setSetAside(null)} />
      )}

      {/* Top Header & App Bar */}
      <header className="md:sticky top-0 z-50 backdrop-blur-md bg-black/70 border-b border-white/10 px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Brand & Subtractive Lab Title */}
          <div className="flex items-center gap-3">
            <SynthLabLogo size={48} />
            <div className="flex flex-col gap-1">
              <SectionBar />
              <h1 className="relative -top-[0.1em] text-2xl sm:text-3xl font-bold tracking-wide font-mono text-white leading-none" aria-label="SynthLab">
                <span className="text-[1.15em]" aria-hidden="true">S</span>
                <span className="-ml-[0.03em]" aria-hidden="true">ynth</span>
                <span className="text-[1.15em]" aria-hidden="true">L</span>
                <span className="-ml-[0.02em]" aria-hidden="true">ab</span>
              </h1>
              <SectionBar />
            </div>
          </div>

          {/* Core Four Modes Navigation Bar (with the autosave pop-up just right of the last tab) */}
          <div className="relative flex items-center gap-2 min-w-0 max-w-full">
          {/* On phones the tabs scroll sideways instead of widening the page */}
          <nav className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-white/10 overflow-x-auto max-w-full min-w-0">
            <button
              type="button"
              onClick={() => setActiveMode('learn')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeMode === 'learn' || isGuide
                  ? 'bg-slate-200 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Learn</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('playground')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeMode === 'playground'
                  ? 'bg-slate-200 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Playground</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('challenges')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeMode === 'challenges'
                  ? 'bg-slate-200 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Challenges</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMode('teacher')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeMode === 'teacher'
                  ? 'bg-slate-200 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Turn In</span>
            </button>
          </nav>
          <div className="shrink-0 md:absolute md:left-full md:top-1/2 md:-translate-y-1/2 md:ml-2 z-10">
            <SaveIndicator status={saveStatus} savedAt={savedAt} />
          </div>
          </div>

          {/* Theme Quick Toggle & Audio Status */}
          <div className="flex items-center gap-2">
            {!isGuide && <button
              type="button"
              onClick={() =>
                setTheme(theme === 'studio-retro' ? 'hardware-bench' : 'studio-retro')
              }
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all border flex items-center gap-1.5 ${
                theme === 'hardware-bench'
                  ? 'bg-slate-300 text-slate-900 border-white/60 shadow-sm'
                  : 'bg-slate-800 text-amber-300 border-amber-500/30'
              }`}
              title="Switch hardware GUI theme"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{theme === 'studio-retro' ? 'Vintage Synth' : 'Modern Synth'}</span>
            </button>}

            {/* Audio: a real button until sound is on (any click starts it too, via the root handler), then a status */}
            {audioStarted ? (
              <span
                role="status"
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono border bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              >
                <Volume2 className="w-3 h-3" aria-hidden="true" />
                Audio Ready
              </span>
            ) : (
              <button
                type="button"
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono border bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 animate-pulse motion-reduce:animate-none"
              >
                <VolumeX className="w-3 h-3" aria-hidden="true" />
                Click to Enable
              </button>
            )}
          </div>
        </div>
      </header>

      {/* An assignment link with two or more quests gets a step bar (hidden everywhere else). */}
      {!review && (
        <AssignmentBar
          title={assignmentCode}
          assignedTasks={assignedTasks}
          learnAssigned={learnAssigned}
          onOpenLearn={() => setActiveMode('learn')}
          completedTasks={completedTasks}
          briefWork={briefWork}
          here={activeMode === 'challenges' ? challengeCategory : activeMode === 'teacher' ? 'turnin' : activeMode === 'learn' ? 'learn' : null}
          onOpenQuest={(cat) => {
            setActiveMode('challenges');
            setQuestRequest((q) => ({ cat, n: (q?.n ?? 0) + 1 }));
          }}
          onOpenTurnIn={() => setActiveMode('teacher')}
        />
      )}

      {/* Main App Workspace */}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 flex-1 space-y-4">
        {/* Mode A: Guided Walkthrough Overlay */}
        {activeMode === 'learn' && (
          <ModeLearn
            engine={engine}
            theme={theme}
            params={params}
            onLoadParams={loadParams}
            onHighlight={setHighlightSection}
            onGoToChallenges={() => setActiveMode('challenges')}
            onOpenGuide={(g) => setActiveMode(g)}
          />
        )}

        {/* Optional: the synth guides (Soundtrap, Retro Synth) */}
        {activeMode === 'soundtrap' && (
          <ModeGuide
            guide={SOUNDTRAP_GUIDE}
            engine={engine}
            patch={stPatch}
            onLoadPatch={loadStPatch}
            onHighlight={setGuideHighlight}
            onGoToChallenges={() => setActiveMode('challenges')}
            onBackToLearn={() => setActiveMode('learn')}
          />
        )}
        {activeMode === 'retro' && (
          <ModeGuide
            guide={RETRO_GUIDE}
            engine={engine}
            patch={rsPatch}
            onLoadPatch={loadRsPatch}
            onHighlight={setGuideHighlight}
            onGoToChallenges={() => setActiveMode('challenges')}
            onBackToLearn={() => setActiveMode('learn')}
          />
        )}

        {/* Mode B: The Playground Rack */}
        {activeMode === 'playground' && (
          <ModePlayground
            engine={engine}
            params={params}
            theme={theme}
            onThemeToggle={() =>
              setTheme(theme === 'studio-retro' ? 'hardware-bench' : 'studio-retro')
            }
            onLoadPreset={handleLoadPreset}
            onParamChange={handleParamChange}
          />
        )}

        {/* Mode C: Challenge Quests */}
        {activeMode === 'challenges' && (
          <ModeChallenges
            engine={engine}
            params={params}
            theme={theme}
            onThemeChange={(newTheme) => setTheme(newTheme)}
            onLoadParams={loadParams}
            onRecordScore={handleRecordTaskScore}
            completedTasks={completedTasks}
            briefWork={briefWork}
            onSaveBrief={handleSaveBrief}
            onGoToPlayground={() => setActiveMode('playground')}
            onGoToReport={() => setActiveMode('teacher')}
            assignedTasks={assignedTasks}
            onCategoryChange={setChallengeCategory}
            openCategory={questRequest}
            lastCategory={challengeCategory}
          />
        )}

        {/* Mode D: Teacher Grade Report & Assignment Sharing */}
        {activeMode === 'teacher' && (
          <ModeTeacher
            currentParams={params}
            completedTasks={completedTasks}
            assignmentCodeFromUrl={assignmentCode}
            assignedTasks={assignedTasks}
            learnAssigned={learnAssigned}
            onClearAssignment={handleClearAssignment}
            sharedReport={sharedReport}
            onLoadParams={loadParams}
            restoredName={restoredName}
            onRestore={handleRestore}
            onCodeSaved={handleCodeSaved}
            batchText={batchText}
            onBatchTextChange={setBatchText}
            onGradeBatch={() => {
              setIsBatchOpen(true);
              handleGradeBatch();
            }}
            briefWork={briefWork}
            onPlayBrief={handlePlayBrief}
            saveStatus={saveStatus}
          />
        )}

        {rackTucked && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setShowRackAnyway(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15 text-xs font-mono flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5" /> Show synth
            </button>
          </div>
        )}

        {!rackTucked && (<>
        {/* Primary Synthesizer Hardware Chassis (Active Theme) */}
        <section id="synth-hardware-rack" className="w-full scroll-mt-36">
          {activeMode === 'soundtrap' ? (
            <SoundtrapView patch={stPatch} onChange={handleStChange} highlight={guideHighlight} />
          ) : activeMode === 'retro' ? (
            <RetroView patch={rsPatch} onChange={handleRsChange} highlight={guideHighlight} />
          ) : theme === 'studio-retro' ? (
            <StudioRetroView
              params={params}
              engine={engine}
              onParamChange={handleParamChange}
              highlightKey={highlightSection}
            />
          ) : (
            <MinilogueView
              params={params}
              engine={engine}
              onParamChange={handleParamChange}
              highlightKey={highlightSection}
            />
          )}
        </section>

        {/* Virtual Keyboard Controller Dock */}
        <section id="synth-keyboard-section" className="w-full">
          <Keyboard engine={engine} theme={theme} params={params} />
        </section>
        </>)}
      </main>

      {/* Batch Grading */}
      <BatchGradeModal
        isOpen={isBatchOpen}
        onClose={() => setIsBatchOpen(false)}
        text={batchText}
        onTextChange={setBatchText}
        result={batchResult}
        isGrading={isGrading}
        onGrade={handleGradeBatch}
        onClear={() => {
          if (review) handleExitReview();
          setBatchResult(null);
          setBatchText('');
        }}
        onReview={handleStartReview}
        onPlayBrief={handlePlayBrief}
      />
      {reviewEntry && review && !isBatchOpen && (
        <BatchReviewBar
          entry={reviewEntry}
          position={review.pos}
          total={review.order.length}
          onPrev={() => showReviewAt(review.order, review.pos - 1)}
          onNext={() => showReviewAt(review.order, review.pos + 1)}
          onBackToList={() => setIsBatchOpen(true)}
          onExit={handleExitReview}
        />
      )}
    </div>
  );
}

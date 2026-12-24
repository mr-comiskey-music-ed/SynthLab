import type { SaveStatus } from './AutosaveUI';
import React, { useState, useEffect, useRef } from 'react';
import { SynthParams, StudentSubmission, BriefWork, PhraseId } from '../types';
import { encodeSubmission, decodeSubmission, DecodedSubmission } from '../utils/submissionCodec';
import { gradesFor, headlineScore, Grades, taskInfo, gradedTaskIds, gradedDoneCount, PATCH_GRADE_NOTE, PATCH_GRADE_RULE } from '../utils/taskCatalog';
import { helpUsed } from '../utils/helpUsed';
import { QuestBoxes, scoreLabel } from './QuestBoxes';
import { learnSummary } from '../utils/learnProgress';
import { soundtrapSummary } from '../utils/soundtrap';
import { retroSummary } from '../utils/retroSynth';
import { AssignmentLinkBuilder } from './AssignmentLinkBuilder';
import { formatDate, doneLabel } from '../utils/batchGrading';
import { copyText } from '../utils/copyText';
import { useKept } from '../utils/useKept';
import { progressSignature } from '../utils/progressGuard';
import {
  GraduationCap,
  Check,
  ShieldCheck,
  X,
  Award,
  AlertTriangle,
  Copy,
  ListChecks,
  Headphones,
  Loader2,
  Circle,
  RotateCcw,
  Wrench,
  ChevronDown,
  Play,
} from 'lucide-react';

export interface SharedReport {
  code: string;
  decoded: DecodedSubmission | null;
}

interface ModeTeacherProps {
  currentParams: SynthParams;
  completedTasks: { taskId: string; taskTitle: string; score: number }[];
  assignmentCodeFromUrl?: string;
  /** Tasks picked in the assignment link; empty = all tasks. */
  assignedTasks?: string[];
  /** The link made Learn a required step. */
  learnAssigned?: boolean;
  /** Go back to every task counting (the assignment is remembered with the saved work). */
  onClearAssignment?: () => void;
  /** A code that arrived in the page link (?report=...). */
  sharedReport?: SharedReport | null;
  onLoadParams: (params: SynthParams) => void;
  /** The class paste box: codes live in the app so the results window can reuse them. */
  batchText: string;
  onBatchTextChange: (text: string) => void;
  /** Open the batch results and grade what is in the box. */
  onGradeBatch: () => void;
  /** Name from a code the student restored from; used to prefill the name box. */
  restoredName?: string;
  /** Bring work back from a decoded code. Returns a sentence describing what came back. */
  onRestore: (decoded: DecodedSubmission) => string;
  /** The student just made a code, so what is on screen is saved in it. */
  onCodeSaved: () => void;
  /** The student's saved Sound Design Brief patches. */
  briefWork: Record<string, BriefWork>;
  /** Play a saved sound (brief or My Preset) in its musical context. */
  onPlayBrief: (taskId: string, params: SynthParams, phrase?: PhraseId) => void;
  /** Whether this browser is autosaving ('failed' = blocked). */
  saveStatus?: SaveStatus;
}

export { scoreLabel };

type LearnInfo = { done: number; total: number } | undefined;

/**
 * One small box per part of the app, in the order students meet them: Learn, then the quests.
 * Patch Master is its own grade (effort), so it sits apart after a divider. Boxes are neutral;
 * only the small label carries the quest's color, as the quest kickers do.
 */
const GradeBoxes: React.FC<{
  grades: Grades;
  learn?: LearnInfo;
  compact?: boolean;
  /** Kept for callers; the overall task count was dropped (each box says what it needs). */
  completed?: { taskId: string }[];
  assigned?: string[];
  /** Optional Soundtrap Synth Guide; its box shows only once a step is finished. */
  soundtrap?: LearnInfo;
  /** Optional Retro Synth Guide; its box shows only once a step is finished. */
  retro?: LearnInfo;
  /** The assignment link made Learn required. */
  learnAssigned?: boolean;
}> = ({ grades, learn, compact, soundtrap, retro, learnAssigned }) => {
  const box = `${compact ? 'px-2.5 py-1' : 'px-3 py-1.5'} rounded bg-black/40 border border-white/15 min-w-0`;
  const big = compact ? 'text-sm' : 'text-lg';
  const label = 'block text-[11px] uppercase tracking-wider font-bold';
  const sub = 'block text-[11px] text-slate-400';
  const learnDone = learn && learn.total > 0 && learn.done >= learn.total;
  const doneMark = (d: boolean) => (d ? <Check className="inline w-3.5 h-3.5 ml-1 -mt-0.5 text-emerald-400" aria-label="finished" /> : null);

  // The % only covers what's done; the count beside it says how much that is.
  const onThose = (score: number | null) => (score === null ? '' : <> · <b className="text-slate-100">{score}%</b> on those</>);

  const main: React.ReactNode[] = [];
  main.push(
    <div key="learn" className={box} title="Learn: work through every step before the challenges">
      <span className={`${label} text-indigo-300`}>Learn{learnAssigned ? <span className="ml-1 text-amber-300 normal-case tracking-normal">· assigned</span> : null}</span>
      {learn ? (
        <>
          <span className={`${big} font-bold text-white`}>{learn.done}/{learn.total}{doneMark(!!learnDone)}</span>
          <span className={sub}>steps{learnDone ? '' : ` · ${learn.total - learn.done} to go`}</span>
        </>
      ) : (
        <>
          <span className={`${big} font-bold text-slate-500`}>?</span>
          <span className={sub}>not recorded</span>
        </>
      )}
    </div>
  );
  if (grades.ear)
    main.push(
      <div key="ear" className={box} title="Quest 1: A/B Ear Training. 25% for answering, 75% more for hearing it right.">
        <span className={`${label} text-cyan-300`}>Ear Training</span>
        <span className={`${big} font-bold text-white`}>{grades.ear.done}/{grades.ear.total}{doneMark(grades.ear.done >= grades.ear.total)}</span>
        <span className={sub}>answered{onThose(grades.ear.score)}</span>
      </div>
    );
  if (grades.doctor)
    main.push(
      <div key="doc" className={box} title="Quest 2: Synth Doctor">
        <span className={`${label} text-emerald-300`}>Synth Doctor</span>
        <span className={`${big} font-bold text-white`}>{grades.doctor.done}/{grades.doctor.total}{doneMark(grades.doctor.done >= grades.doctor.total)}</span>
        <span className={sub}>fixed{onThose(grades.doctor.score)}</span>
      </div>
    );
  if (grades.myPresets)
    main.push(
      <div key="mine" className={box} title="My Presets are graded by your teacher's ear">
        <span className={`${label} text-violet-300`}>My Presets</span>
        <span className={`${big} font-bold text-white`}>
          {grades.myPresets.submitted}/{grades.myPresets.total}{doneMark(grades.myPresets.submitted >= grades.myPresets.total)}
        </span>
        <span className={sub}>turned in · by ear</span>
      </div>
    );
  if (grades.design)
    main.push(
      <div key="design" className={box} title="Sound Design Briefs are graded by your teacher's ear">
        <span className={`${label} text-fuchsia-300`}>Sound Design</span>
        <span className={`${big} font-bold text-white`}>
          {grades.design.submitted}/{grades.design.total}{doneMark(grades.design.submitted >= grades.design.total)}
        </span>
        <span className={sub}>turned in · by ear</span>
      </div>
    );

  const guides = (
    [
      ['Soundtrap Guide', 'the Soundtrap Synth Guide', soundtrap],
      ['Retro Synth Guide', 'the Retro Synth Guide', retro],
    ] as const
  ).filter(([, , g]) => g && g.done > 0);

  const pm = grades.patchMaster && (
    <div className={box} title={`Each patch: ${PATCH_GRADE_NOTE}`}>
      <span className={`${label} text-amber-300`}>Patch Master</span>
      <span className={`${big} font-bold text-white`}>
        {grades.patchMaster.tried}/{grades.patchMaster.total}{doneMark(grades.patchMaster.tried >= grades.patchMaster.total && !grades.patchMaster.open)}
      </span>
      <span className={sub}>
        tried{onThose(grades.patchMaster.score)}
        {!compact && grades.patchMaster.open > 0 ? ` · ${grades.patchMaster.open} not final yet` : ''}
        {!compact && grades.patchMaster.avgBestMatch !== null ? ` · avg match ${grades.patchMaster.avgBestMatch}%` : ''}
      </span>
    </div>
  );

  if (compact) {
    return (
      <div className="flex flex-wrap items-stretch gap-2 font-mono">
        {main}
        {pm && <span className="w-px self-stretch bg-white/15 mx-0.5" aria-hidden />}
        {pm}
      </div>
    );
  }
  return (
    <div className="font-mono space-y-2">
      <div className="flex flex-col lg:flex-row gap-2 lg:items-stretch">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 flex-1">{main}</div>
        {pm && (
          <div className="lg:w-52 lg:pl-2 lg:border-l border-white/15 flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 lg:-mt-0.5">Separate grade · effort</span>
            {pm}
          </div>
        )}
      </div>
      {guides.length > 0 && (
        <p className="text-[11px] text-slate-400">
          Optional extras:{' '}
          {guides.map(([name, long, g], i) => (
            <span key={name} title={`${long} (not graded)`}>
              {i > 0 && ' · '}
              <b className="text-sky-300">{name}</b> {g!.done}/{g!.total} steps
            </span>
          ))}
        </p>
      )}
    </div>
  );
};

const BAD_CODE = 'That code couldn’t be read. It may be incomplete, mistyped or edited. Ask the student to copy it again.';

export const ModeTeacher: React.FC<ModeTeacherProps> = ({
  currentParams,
  completedTasks,
  assignmentCodeFromUrl = 'SYNTH_LAB_01',
  assignedTasks = [],
  learnAssigned = false,
  onClearAssignment,
  sharedReport = null,
  onLoadParams,
  restoredName,
  onRestore,
  onCodeSaved,
  batchText,
  onBatchTextChange,
  onGradeBatch,
  briefWork,
  onPlayBrief,
  saveStatus = 'idle',
}) => {
  // useKept: the name and code are still here after a trip to another tab (this visit only, never stored).
  const [studentName, setStudentName] = useKept<string>('turnin:name', '');
  // The student's own locked submission
  const [submission, setSubmission] = useKept<StudentSubmission | null>('turnin:submission', null);
  const [rawReportCode, setRawReportCode] = useKept<string>('turnin:code', '');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [isLocking, setIsLocking] = useState(false);
  const codeBoxRef = useRef<HTMLTextAreaElement>(null);

  // Restoring progress from an earlier code
  const [restoreText, setRestoreText] = useState('');
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  useEffect(() => {
    if (restoredName) setStudentName((cur) => cur.trim() ? cur : restoredName);
  }, [restoredName]);
  const handleRestore = async () => {
    if (!restoreText.trim()) return;
    setIsRestoring(true);
    const decoded = await decodeSubmission(restoreText);
    setIsRestoring(false);
    if (!decoded) {
      setRestoreMsg({ ok: false, text: BAD_CODE });
      return;
    }
    setRestoreMsg({ ok: true, text: onRestore(decoded) });
    setRestoreText('');
  };

  // A code the teacher checked (or that came in the link)
  const [checked, setChecked] = useState<DecodedSubmission | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [patchLoaded, setPatchLoaded] = useState(false);
  // Teacher tools stay closed so students see only their own report. They open on their own
  // when the teacher already has codes pasted (coming back from grading) or a shared code failed.
  const [teacherToolsOpen, setTeacherToolsOpen] = useState(() => !!batchText.trim() || !!sharedReport);
  useEffect(() => {
    if (verificationError) setTeacherToolsOpen(true);
  }, [verificationError]);

  useEffect(() => {
    if (!sharedReport) return;
    if (sharedReport.decoded) {
      setChecked(sharedReport.decoded);
      setPatchLoaded(false);
    } else {
      setVerificationError(BAD_CODE);
    }
  }, [sharedReport]);


  const grades = gradesFor(completedTasks, assignedTasks);
  const gradedIds = gradedTaskIds(assignedTasks);
  const doneCount = gradedDoneCount(completedTasks, assignedTasks);

  // A code only holds what was there when it was made. If the name or the work has changed since, ask for a new one.
  const codeSignature = JSON.stringify([studentName.trim(), assignmentCodeFromUrl, assignedTasks, learnAssigned, progressSignature(completedTasks, briefWork)]);
  const [codeMadeFor, setCodeMadeFor] = useKept('turnin:madeFor', '');
  const codeIsOld = !!submission && codeMadeFor !== codeSignature;

  const handleLockSubmission = async () => {
    if (!studentName.trim()) {
      alert('Type your name first, then click Get My Code.');
      return;
    }
    const newSub: StudentSubmission = {
      studentName: studentName.trim(),
      assignmentCode: assignmentCodeFromUrl,
      timestamp: Date.now(),
      totalScore: headlineScore(grades),
      completedTasks,
      assignedTasks,
      encodedVerification: '',
      patchUrl: '',
      briefs: Object.keys(briefWork).length ? briefWork : undefined,
      learn: learnSummary(),
      learnAssigned: learnAssigned || undefined,
      gradeRule: PATCH_GRADE_RULE,
      help: helpUsed(),
      soundtrap: soundtrapSummary().done > 0 ? soundtrapSummary() : undefined,
      retro: retroSummary().done > 0 ? retroSummary() : undefined,
      // A code restored from a different name is flagged for the teacher.
      restoredFrom:
        restoredName && restoredName.trim().toLowerCase() !== studentName.trim().toLowerCase() ? restoredName : undefined,
    };
    setIsLocking(true);
    const code = await encodeSubmission(newSub, currentParams);
    setIsLocking(false);
    setSubmission(newSub);
    setCodeMadeFor(codeSignature);
    onCodeSaved();
    setRawReportCode(code);
    setCopyState('idle');
  };

  const handleCopySubmissionCode = async () => {
    if (!rawReportCode) return;
    const ok = await copyText(rawReportCode);
    if (ok) {
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2500);
    } else {
      // Clipboard blocked: select the code so the student can press Ctrl+C.
      codeBoxRef.current?.focus();
      codeBoxRef.current?.select();
      setCopyState('manual');
    }
  };

  const checkedSub = checked?.submission;

  return (
    <div id="mode-teacher-panel" className="space-y-4 mb-4 max-w-6xl mx-auto">
      <div className="rounded-xl bg-[#0f141c] border border-white/15 p-6 shadow-xl">
        <div className="space-y-4 border-b border-white/10 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <GraduationCap className="w-7 h-7 text-amber-400" />
            <div>
              <span className="text-[11px] font-mono text-amber-400 uppercase tracking-widest font-bold">
                TURN IN
              </span>
              <h2 className="text-lg font-bold text-white">Turn in your work</h2>
            </div>
          </div>

          {/* What you made: the sounds first (playable), then what's finished. A session should end on the work, not a form. */}
          {(Object.keys(briefWork).length > 0 || completedTasks.length > 0) && (
            <div className="rounded-lg bg-black/30 border border-white/10 p-3">
              <span className="text-[11px] font-mono text-amber-400 uppercase tracking-widest font-bold">What you made</span>
              {Object.keys(briefWork).length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {(Object.entries(briefWork) as [string, BriefWork][]).map(([id, w]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onPlayBrief(id, w.params, w.phrase)}
                      title={`Play: ${taskInfo(id)?.title ?? id}`}
                      className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-white border border-white/15 text-xs flex items-center gap-1.5"
                    >
                      <Play className="w-3 h-3" /> {w.name || taskInfo(id)?.shortTitle || 'Saved sound'}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-slate-300 mt-1.5">
                {completedTasks.length} task{completedTasks.length === 1 ? '' : 's'} finished
                {Object.keys(briefWork).length > 0
                  ? ` and ${Object.keys(briefWork).length} sound${Object.keys(briefWork).length === 1 ? '' : 's'} saved`
                  : ''}
                . Nice work.
              </p>
            </div>
          )}

          <GradeBoxes grades={grades} learn={learnSummary()} soundtrap={soundtrapSummary()} retro={retroSummary()} completed={completedTasks} assigned={assignedTasks} learnAssigned={learnAssigned} />
        </div>

        {/* Name input & Generate Code button */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end mb-6">
          <div className="md:col-span-5">
            <label className="block text-xs font-mono text-slate-300 font-semibold mb-1.5">
              Your Name
            </label>
            <input
              type="text"
              placeholder="First name and last initial"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-black/50 text-slate-100 font-mono text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
            />
          </div>

          <div className="md:col-span-4">
            {/* No overall "n/43": the boxes above say what each quest needs. */}
            <div className="text-xs font-mono text-slate-400 py-2">
              Your code holds everything above, plus your current patch.
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleLockSubmission}
              disabled={isLocking}
              className="w-full py-2.5 px-3 rounded-lg bg-slate-100 hover:bg-white text-slate-950 disabled:opacity-60 font-mono font-bold text-xs uppercase flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              {isLocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              {submission ? 'Update My Code' : 'Get My Code'}
            </button>
          </div>
        </div>

        {/* Learn, when the link requires it */}
        {learnAssigned && (() => {
          const l = learnSummary();
          const done = l.total > 0 && l.done >= l.total;
          return (
            <div className={`mb-3 px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center gap-2 ${done ? 'bg-emerald-500/10 border-emerald-500/30 text-slate-200' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'}`} data-testid="learn-required">
              {done ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
              {done ? `Learn: all ${l.total} steps done.` : `Not finished yet! Learn is part of this assignment: ${l.done} of ${l.total} steps done.`}
            </div>
          );
        })()}

        {/* The assignment is remembered with the saved work, so there has to be a way out of it. */}
        {(assignedTasks.length > 0 || learnAssigned) && onClearAssignment && (
          <p className="mb-3 text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-x-2">
            Graded on the tasks in your teacher’s assignment link. Anything else is extra.
            <button type="button" onClick={onClearAssignment} className="underline underline-offset-2 text-slate-300 hover:text-white">
              Not doing that assignment? Count every task
            </button>
          </p>
        )}

        {/* Assigned task checklist */}
        {assignedTasks.length > 0 && (
          <div className="mb-6 p-4 rounded-xl bg-black/40 border border-white/10">
            <span className="block text-xs font-mono text-slate-400 uppercase tracking-wider font-semibold mb-2">
              Your assignment ({doneCount}/{gradedIds.length} done) · do these in the Challenges tab:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {gradedIds.map((id) => {
                const done = completedTasks.find((t) => t.taskId === id);
                return (
                  <div
                    key={id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs font-mono border ${
                      done ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-slate-900/60 border-white/5'
                    }`}
                  >
                    <span className={`flex items-center gap-1.5 min-w-0 ${done ? 'text-slate-200' : 'text-slate-400'}`}>
                      {done ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      )}
                      <span className="truncate" title={taskInfo(id)?.title}>{taskInfo(id)?.title ?? id}</span>
                    </span>
                    <span className={`shrink-0 font-bold ${done ? 'text-emerald-400' : 'text-slate-600'}`}>
                      {done ? scoreLabel({ ...done, taskId: id }) : 'not done'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Turning in always needs a code; how urgent that is depends on whether this browser is saving. */}
        {saveStatus === 'failed' ? (
          <p className="mb-4 text-xs font-mono text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            <b>This browser isn't saving your work.</b> Click Get My Code and paste it into Google Classroom
            before you close or refresh this page. Anything not in a code is gone when the page closes.
          </p>
        ) : (
          <p className="mb-4 text-xs font-mono text-slate-300 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
            Your work is kept in this browser on this computer. To turn it in, click Get My Code and paste it into
            Google Classroom.
          </p>
        )}


        {/* Submission code */}
        {submission && codeIsOld && (
          <p className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs font-mono text-amber-200" role="status">
            Your name or your work has changed since you made your code. Click <b>Update My Code</b> above, then copy the new one.
          </p>
        )}
        {submission && !codeIsOld && (
          <div className="p-5 rounded-xl bg-black/70 border border-emerald-500/50 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Check className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono font-bold text-emerald-300 uppercase tracking-wide">
                  Your code is ready
                </span>
              </div>
              <GradeBoxes grades={gradesFor(submission.completedTasks, submission.assignedTasks, submission.gradeRule)} learn={submission.learn} soundtrap={submission.soundtrap} retro={submission.retro} completed={submission.completedTasks} assigned={submission.assignedTasks} learnAssigned={submission.learnAssigned} compact />
            </div>

            <div className="space-y-3 pt-3 border-t border-white/10">
              <label className="block text-xs font-mono text-emerald-300 font-bold uppercase tracking-wider">
                Your code for Google Classroom
              </label>
              <textarea
                ref={codeBoxRef}
                readOnly
                rows={3}
                value={rawReportCode}
                onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                className="w-full px-3 py-2 rounded-lg bg-black/90 text-emerald-400 font-mono text-xs border border-emerald-500/40 focus:outline-none focus:ring-2 focus:ring-emerald-400 break-all"
              />

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-xs font-mono text-slate-300 max-w-md flex-1">
                  {copyState === 'manual' ? (
                    <span className="text-amber-300">
                      Your browser blocked copying. The code is selected — press <b>Ctrl+C</b> to copy it.
                    </span>
                  ) : (
                    'Copy this code and paste it into your Google Classroom assignment.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={handleCopySubmissionCode}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 active:scale-95 transition-all flex-shrink-0"
                >
                  {copyState === 'copied' ? (
                    <>
                      <Check className="w-4 h-4" />
                      Code Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Code
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Teacher tools: grade a whole class, make an assignment link. Behind a button so students aren't confused by them. */}
        <div className="mt-6 pt-4 border-t border-white/10 space-y-3">
          <button
            type="button"
            onClick={() => setTeacherToolsOpen((o) => !o)}
            aria-expanded={teacherToolsOpen}
            aria-controls="teacher-tools-panel"
            className={`px-3 py-1.5 rounded-lg border font-mono font-bold text-xs uppercase flex items-center gap-1.5 transition-colors ${
              teacherToolsOpen
                ? 'bg-slate-700 text-white border-white/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-white/15'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Teacher Tools
            <ChevronDown className={`w-3.5 h-3.5 transition-transform motion-reduce:transition-none ${teacherToolsOpen ? 'rotate-180' : ''}`} />
          </button>
          {teacherToolsOpen && (
          <div id="teacher-tools-panel" className="space-y-2">
          <div className="flex flex-col lg:flex-row lg:items-stretch gap-2">
            <div className="flex-1 min-w-0">
              <label htmlFor="batch-codes" className="block text-xs font-mono text-amber-400 font-bold mb-1">
                Grade a Class
              </label>
              <textarea
                id="batch-codes"
                rows={2}
                value={batchText}
                onChange={(e) => onBatchTextChange(e.target.value)}
                placeholder="Paste your students' codes here: one per line, or a whole column copied from Google Classroom or a spreadsheet..."
                className="w-full px-3 py-1.5 rounded bg-black/70 text-slate-100 font-mono text-xs border border-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 resize-y"
              />
            </div>
            <div className="flex lg:flex-col gap-2 lg:justify-end shrink-0">
              <button
                type="button"
                onClick={onGradeBatch}
                disabled={!batchText.trim()}
                className="px-3 py-1.5 rounded bg-slate-100 hover:bg-white text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed font-mono font-bold text-xs uppercase flex items-center justify-center gap-1"
              >
                <ListChecks className="w-3.5 h-3.5" />
                Grade Class
              </button>
            </div>
          </div>
          {verificationError && (
            <div className="p-2 rounded bg-red-950/80 border border-red-500/60 text-red-200 text-xs font-mono flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
              <span>{verificationError}</span>
            </div>
          )}
          <AssignmentLinkBuilder />
          <details className="rounded-lg border border-white/10 bg-black/30 px-3 py-2" open={!!restoreMsg}>
            <summary className="cursor-pointer text-xs font-mono text-slate-300 font-semibold">
              Bring in a student's code
            </summary>
            <p className="mt-1 text-[11px] font-mono text-slate-400">
              For a student on a different computer, or whose browser lost their work: paste the last code they made.
              Their finished work comes onto this computer and they keep going. If the name in that code isn't the name
              they type later, their new code is flagged for you.
            </p>
            <div className="mt-2 flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={restoreText}
                onChange={(e) => {
                  setRestoreText(e.target.value);
                  setRestoreMsg(null);
                }}
                placeholder="Paste the student’s last code..."
                className="flex-1 min-w-0 px-3 py-1.5 rounded bg-black/70 text-slate-100 font-mono text-xs border border-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 resize-y"
              />
              <button
                type="button"
                onClick={handleRestore}
                disabled={!restoreText.trim() || isRestoring}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-white/15 text-slate-200 font-mono font-bold text-xs uppercase flex items-center justify-center gap-1 sm:self-end"
              >
                {isRestoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                Bring In
              </button>
            </div>
            {restoreMsg && (
              <p className={`mt-2 text-xs font-mono ${restoreMsg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{restoreMsg.text}</p>
            )}
          </details>
          </div>
          )}
        </div>
      </div>


      {/* Checked student's report */}
      {checkedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-950 border-2 border-white/15 p-6 shadow-2xl text-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-mono text-amber-400 uppercase tracking-widest font-bold">
                    VERIFIED GRADE REPORT
                  </span>
                  <h2 className="text-lg font-bold text-white">Subtractive Synthesis Lab</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChecked(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-900/80 border border-white/10 font-mono text-xs">
              <div>
                <span className="text-slate-400 block mb-0.5">Student Name:</span>
                <strong className="text-white text-sm">{checkedSub.studentName}</strong>
                {checkedSub.timestamp > 0 && (
                  <span className="block text-[11px] text-slate-500 mt-0.5">Submitted {formatDate(checkedSub.timestamp)}</span>
                )}
              </div>
              <div>
                <GradeBoxes grades={gradesFor(checkedSub.completedTasks, checkedSub.assignedTasks, checkedSub.gradeRule ?? 1)} learn={checkedSub.learn} soundtrap={checkedSub.soundtrap} retro={checkedSub.retro} completed={checkedSub.completedTasks} assigned={checkedSub.assignedTasks} learnAssigned={checkedSub.learnAssigned} compact />
                <span className="block text-[11px] text-slate-500 mt-1">
                  {doneLabel(checkedSub)} {checkedSub.assignedTasks?.length ? 'assigned ' : ''}tasks · {checkedSub.assignmentCode}
                </span>
              </div>
            </div>

            <QuestBoxes
              completedTasks={checkedSub.completedTasks}
              assignedTasks={checkedSub.assignedTasks}
              briefs={checkedSub.briefs}
              learn={checkedSub.learn}
              learnAssigned={checkedSub.learnAssigned}
              gradeRule={checkedSub.gradeRule ?? 1}
              soundtrap={checkedSub.soundtrap}
              retro={checkedSub.retro}
              onPlay={onPlayBrief}
              onLoad={(p) => {
                onLoadParams(p);
                setPatchLoaded(false);
              }}
            />

            {checked?.patchParams && (
              <button
                type="button"
                onClick={() => {
                  onLoadParams(checked.patchParams!);
                  setPatchLoaded(true);
                }}
                className="w-full py-2.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-mono font-bold text-xs uppercase flex items-center justify-center gap-1.5"
              >
                {patchLoaded ? <Check className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                {patchLoaded ? 'Patch loaded on the synth' : 'Load their current patch onto the synth'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

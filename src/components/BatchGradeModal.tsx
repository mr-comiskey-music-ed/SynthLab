import React, { useMemo, useState } from 'react';
import {
  X,
  ListChecks,
  AlertTriangle,
  Download,
  Headphones,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Lightbulb,
  Lock,
  Loader2,
} from 'lucide-react';
import {
  BatchParseResult,
  BatchEntry,
  classPatterns,
  leastAttempted,
  downloadBatchCsv,
  formatDate,
  STRUGGLE_THRESHOLD,
} from '../utils/batchGrading';
import { ALL_TASKS, PATCH_GRADE_NOTE, gradedDoneCount } from '../utils/taskCatalog';
import { SynthParams, PhraseId } from '../types';
import { QuestBoxes } from './QuestBoxes';

type SortKey = 'name' | 'score' | 'effort' | 'tasks';

interface BatchGradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
  onTextChange: (text: string) => void;
  result: BatchParseResult | null;
  isGrading: boolean;
  onGrade: () => void;
  onClear: () => void;
  /** Load patches in this order (entry ids), starting at position `start`. */
  onReview: (order: number[], start: number) => void;
  /** Play a student's saved sound (brief or My Preset) in its musical context. */
  onPlayBrief: (taskId: string, params: SynthParams, phrase?: PhraseId) => void;
}

export const gradeColor = (pct: number) =>
  pct >= 90 ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40'
  : pct >= 70 ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
  : 'text-rose-300 bg-rose-500/15 border-rose-500/40';

const lastName = (full: string) => {
  const parts = full.trim().split(/\s+/);
  return (parts.length > 1 ? parts[parts.length - 1] + ' ' + parts.slice(0, -1).join(' ') : full).toLowerCase();
};

/** A scored quest: how much is done, then the % on it (nothing done yet = just the count). */
const ScoreCell: React.FC<{ g: { score: number | null; done: number; total: number } | null; title: string }> = ({ g, title }) => {
  const base = 'text-center text-[11px] leading-4 rounded border px-0.5 tabular-nums whitespace-nowrap';
  if (!g) return <span className={`${base} text-slate-600 border-transparent`} title={`${title}: not assigned`}>–</span>;
  return (
    <span className={`${base} ${g.score === null ? NEUTRAL.off : gradeColor(g.score)}`} title={title}>
      <span className="block text-slate-300">{g.done}/{g.total}</span>
      <b className="block">{g.score === null ? '—' : `${g.score}%`}</b>
    </span>
  );
};

const CATEGORY_SHORT: Record<string, string> = {
  'Patch Matcher': 'Patch',
  'Synth Doctor': 'Doctor',
  'Blind Ear Test': 'Ear',
  'Sound Design': 'Design',
  'My Presets': 'Presets',
};

/** One tiny, fixed-width grade cell so six of them fit on a single line per student. */
// Neutral cells; the column headings carry the quest colors.
const NEUTRAL = { on: 'text-slate-100 bg-white/10 border-white/30', off: 'text-slate-400 bg-transparent border-white/10' };
const TONES: Record<string, { on: string; off: string }> = { indigo: NEUTRAL, violet: NEUTRAL, fuchsia: NEUTRAL };
const Cell: React.FC<{
  kind: 'pct' | 'count';
  value: number | null;
  total?: number;
  tone?: 'indigo' | 'violet' | 'fuchsia';
  /** Learn only: an older code that never recorded it. */
  unknown?: boolean;
  title?: string;
}> = ({ kind, value, total, tone, unknown, title }) => {
  const base = 'text-center text-[11px] leading-4 font-bold rounded border px-0.5 tabular-nums whitespace-nowrap';
  if (unknown) return <span className={`${base} text-slate-500 border-transparent`} title="Older code: Learn wasn't recorded">?</span>;
  if (value === null) return <span className={`${base} text-slate-600 border-transparent`} title={title ? `${title}: not assigned` : undefined}>–</span>;
  if (kind === 'pct') return <span className={`${base} ${gradeColor(value)}`} title={title}>{value}%</span>;
  const full = total !== undefined && value >= total;
  const t = TONES[tone ?? 'indigo'];
  return (
    <span className={`${base} ${full ? t.on : t.off}`} title={title}>
      {value}/{total}
    </span>
  );
};

export const BatchGradeModal: React.FC<BatchGradeModalProps> = ({
  isOpen,
  onClose,
  text,
  onTextChange,
  result,
  isGrading,
  onGrade,
  onClear,
  onReview,
  onPlayBrief,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [assignmentFilter, setAssignmentFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showPatterns, setShowPatterns] = useState(true);

  const entries = result?.entries ?? [];
  const assignments = useMemo(
    () => Array.from(new Set<string>(entries.map((e) => e.submission.assignmentCode))).sort(),
    [entries]
  );

  const visible: BatchEntry[] = useMemo(() => {
    const list = entries.filter((e) => assignmentFilter === 'all' || e.submission.assignmentCode === assignmentFilter);
    return [...list].sort((a, b) => {
      if (sortKey === 'score') return (b.grades.main?.score ?? -1) - (a.grades.main?.score ?? -1);
      if (sortKey === 'effort') return (b.grades.patchMaster?.score ?? -1) - (a.grades.patchMaster?.score ?? -1);
      if (sortKey === 'tasks')
        return (
          gradedDoneCount(b.submission.completedTasks, b.submission.assignedTasks) -
          gradedDoneCount(a.submission.completedTasks, a.submission.assignedTasks)
        );
      return lastName(a.submission.studentName).localeCompare(lastName(b.submission.studentName));
    });
  }, [entries, sortKey, assignmentFilter]);

  const patterns = useMemo(() => classPatterns(visible), [visible]);
  const skipped = useMemo(() => leastAttempted(visible), [visible]);
  const avgOf = (nums: number[]) => (nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null);
  const earAverage = avgOf(visible.flatMap((e) => (e.grades.ear?.score != null ? [e.grades.ear.score] : [])));
  const doctorAverage = avgOf(visible.flatMap((e) => (e.grades.doctor?.score != null ? [e.grades.doctor.score] : [])));
  const effortAverage = avgOf(visible.flatMap((e) => (e.grades.patchMaster?.score != null ? [e.grades.patchMaster.score] : [])));
  const letterCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of visible) if (e.letter) m.set(e.letter, (m.get(e.letter) || 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visible]);

  if (!isOpen) return null;
  const order = visible.map((e) => e.id);
  const pill = 'px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-5xl rounded-2xl bg-slate-950 border-2 border-amber-500/40 p-5 shadow-2xl text-slate-100 font-mono flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Batch Grade a Class</h2>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Codes and results stay in this tab only. Nothing is saved or sent anywhere.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!result ? (
          /* ---------- Paste view ---------- */
          <div className="space-y-3 flex flex-col min-h-0">
            <p className="text-xs text-slate-300">
              Paste all your students' codes below. One per line works, and so does a whole column copied from
              Google Classroom or a spreadsheet. Names and other text mixed in are ignored. Older (longer) codes work too.
            </p>
            <textarea
              autoFocus
              rows={12}
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              placeholder="Paste student codes here..."
              className="w-full bg-black/70 border border-slate-700 focus:border-amber-400 rounded-lg p-3 text-[11px] text-emerald-400 outline-none resize-none placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={onGrade}
              disabled={!text.trim() || isGrading}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold text-xs uppercase flex items-center justify-center gap-1.5"
            >
              {isGrading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListChecks className="w-4 h-4" />}
              {isGrading ? 'Reading codes…' : 'Grade All Codes'}
            </button>
          </div>
        ) : (
          /* ---------- Results view ---------- */
          <div className="space-y-3 overflow-y-auto pr-1 min-h-0 text-xs">
            {/* Summary */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
                <b className="text-white">{visible.length}</b> graded
              </span>
              {earAverage !== null && (
                <span className={`px-3 py-1.5 rounded-lg border font-bold ${gradeColor(earAverage)}`} title="A/B Ear Training">
                  Ear avg {earAverage}%
                </span>
              )}
              {doctorAverage !== null && (
                <span className={`px-3 py-1.5 rounded-lg border font-bold ${gradeColor(doctorAverage)}`} title="Synth Doctor">
                  Doctor avg {doctorAverage}%
                </span>
              )}
              {letterCounts.map(([letter, n]) => (
                <span key={letter} className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-300">
                  {letter}: <b className="text-white">{n}</b>
                </span>
              ))}
              {effortAverage !== null && (
                <span className={`px-3 py-1.5 rounded-lg border font-bold ${gradeColor(effortAverage)}`} title={`${PATCH_GRADE_NOTE}. Codes made before the new rule keep their old grade.`}>
                  Patch Master avg {effortAverage}%
                </span>
              )}
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={() => downloadBatchCsv(visible)} disabled={!visible.length} className={pill}>
                  <Download className="w-3.5 h-3.5" /> Download CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExpandedId(null);
                    setAssignmentFilter('all');
                    onClear();
                  }}
                  className={pill}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> New Batch
                </button>
              </div>
            </div>

            {/* Problems with the paste */}
            {(result.unreadable.length > 0 || result.duplicatesRemoved > 0) && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-200 space-y-1">
                {result.unreadable.length > 0 && (
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      <b>{result.unreadable.length}</b> code{result.unreadable.length > 1 ? 's' : ''} couldn't be read
                      (incomplete, mistyped or edited):{' '}
                      <span className="font-bold text-amber-100">{result.unreadable.join(', ')}</span>. Ask
                      {result.unreadable.length > 1 ? ' these students' : ' this student'} to copy their code again.
                    </span>
                  </div>
                )}
                {result.duplicatesRemoved > 0 && (
                  <div>
                    {result.duplicatesRemoved} code{result.duplicatesRemoved > 1 ? 's were' : ' was'} pasted more than once. Each is
                    listed once, with a ⚑ in case two students turned in the same code.
                  </div>
                )}
              </div>
            )}

            {entries.length === 0 ? (
              <p className="text-slate-400 p-4 text-center">No readable codes were found in what you pasted.</p>
            ) : (
              <>
                {/* Class patterns */}
                {(patterns.length > 0 || skipped.length > 0) && (
                  <div className="p-3 bg-sky-500/10 border border-sky-500/30 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setShowPatterns(!showPatterns)}
                      className="w-full flex items-center gap-1.5 font-bold text-sky-300"
                    >
                      {showPatterns ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <Lightbulb className="w-4 h-4" /> Class patterns
                    </button>
                    {showPatterns && (
                      <div className="mt-2 space-y-3">
                        {patterns.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] uppercase tracking-wider text-sky-200/70">
                              Where students who tried lost points (wrong answer, not fixed, or under {STRUGGLE_THRESHOLD}%)
                            </div>
                            {patterns.slice(0, 6).map((p) => {
                              const pct = Math.round((100 * p.struggled) / p.attempted);
                              return (
                                <div key={p.taskId} className="flex items-center gap-2 text-[11px]">
                                  <span className="w-16 shrink-0 text-sky-200/70">{CATEGORY_SHORT[p.category]}</span>
                                  <span className="flex-1 min-w-0 text-slate-200" title={p.title}>{p.title}</span>
                                  <div className="w-24 sm:w-32 h-2 rounded-full bg-white/10 overflow-hidden shrink-0">
                                    <div className="h-full bg-sky-400/70" style={{ width: `${pct}%` }} />
                                  </div>
                                  <span className="w-24 shrink-0 text-right text-slate-300">
                                    {p.struggled} of {p.attempted}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {skipped.length > 0 && (
                          <div className="text-[11px] text-slate-300">
                            <span className="text-[11px] uppercase tracking-wider text-sky-200/70">Least attempted: </span>
                            {skipped.slice(0, 4).map((t, i) => (
                              <span key={t.title}>
                                {i > 0 && ' · '}
                                {t.title} <span className="text-slate-500">({t.attempted}/{t.assignedTo})</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-400">Sort:</span>
                  {(['name', 'score', 'effort', 'tasks'] as SortKey[]).map((k) => (
                    <button
                      type="button"
                      key={k}
                      onClick={() => setSortKey(k)}
                      className={`px-2.5 py-1 rounded-lg border ${
                        sortKey === k ? 'bg-amber-500 text-black border-amber-400 font-bold' : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      {k === 'name' ? 'Last name' : k === 'score' ? 'Ear + Doctor' : k === 'effort' ? 'Patch Master' : 'Tasks done'}
                    </button>
                  ))}
                  {assignments.length > 1 && (
                    <>
                      <span className="text-slate-400 ml-2">Assignment:</span>
                      <select
                        value={assignmentFilter}
                        onChange={(e) => setAssignmentFilter(e.target.value)}
                        className="bg-slate-900 border border-white/20 rounded-lg px-2 py-1 text-slate-200"
                      >
                        <option value="all">All</option>
                        {assignments.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onReview(order, 0)}
                    disabled={!order.length}
                    className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Headphones className="w-3.5 h-3.5" /> Review Patches in This Order
                  </button>
                </div>

                {/* Table */}
                <p className="text-[11px] text-slate-400">
                  Each box shows how much is done, then the % on that work. Unfinished work doesn't lower the %.
                </p>
                <div className="border border-white/10 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-[minmax(0,1fr)_repeat(6,3.6rem)_4.5rem] gap-1 px-2 py-1.5 bg-white/5 text-[11px] font-bold uppercase tracking-wider text-slate-400 items-end">
                    <span>Student</span>
                    <span className="text-center text-indigo-300/80" title="Learn walkthrough: steps finished">Learn</span>
                    <span className="text-center text-cyan-300/80" title="Quest 1: A/B Ear Training">Ear</span>
                    <span className="text-center text-emerald-300/80" title="Quest 2: Synth Doctor">Doctor</span>
                    <span className="text-center text-violet-300/80" title="Quest 3: My Presets turned in (graded by ear)">Presets</span>
                    <span className="text-center text-fuchsia-300/80" title="Quest 4: Sound Design briefs turned in (graded by ear)">Design</span>
                    <span className="text-center text-amber-300/80" title={`Quest 5: Patch Master: ${PATCH_GRADE_NOTE}`}>Patch</span>
                    <span />
                  </div>
                  {visible.map((e, pos) => {
                    const open = expandedId === e.id;
                    const s = e.submission;
                    return (
                      <div key={e.id} className="border-t border-white/5">
                        <div
                          onClick={() => setExpandedId(open ? null : e.id)}
                          className="grid grid-cols-[minmax(0,1fr)_repeat(6,3.6rem)_4.5rem] gap-1 px-2 py-1 items-center hover:bg-white/5 cursor-pointer"
                        >
                          <span className="font-bold text-white flex items-center gap-1 min-w-0" title={s.studentName || 'Unnamed student'}>
                            {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                            <span className="truncate">{s.studentName || 'Unnamed student'}</span>
                            {e.flags.length > 0 && (
                              <span
                                className="text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1 rounded shrink-0"
                                title={`Worth a look:\n${e.flags.join('\n')}`}
                              >
                                ⚑ {e.flags.length}
                              </span>
                            )}
                            {s.soundtrap && s.soundtrap.done > 0 && (
                              <span
                                className="text-[11px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 px-1 rounded shrink-0"
                                title="Optional Soundtrap Synth Guide: steps finished (not graded)"
                              >
                                Soundtrap {s.soundtrap.done}/{s.soundtrap.total}
                              </span>
                            )}
                            {s.retro && s.retro.done > 0 && (
                              <span
                                className="text-[11px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 px-1 rounded shrink-0"
                                title="Optional Retro Synth Guide: steps finished (not graded)"
                              >
                                Retro {s.retro.done}/{s.retro.total}
                              </span>
                            )}
                          </span>
                          <Cell kind="count" tone="indigo" value={s.learn ? s.learn.done : null} total={s.learn?.total} unknown={!s.learn} title="Learn steps finished" />
                          <ScoreCell g={e.grades.ear} title="Ear Training: answered, then the % on those (50% for answering, 50% more for hearing it right)" />
                          <ScoreCell g={e.grades.doctor} title="Synth Doctor: tickets fixed, then the % on those" />
                          <Cell kind="count" tone="violet" value={e.grades.myPresets ? e.grades.myPresets.submitted : null} total={e.grades.myPresets?.total} title="My Presets turned in" />
                          <Cell kind="count" tone="fuchsia" value={e.grades.design ? e.grades.design.submitted : null} total={e.grades.design?.total} title="Sound Design briefs turned in" />
                          <ScoreCell
                            g={e.grades.patchMaster && { ...e.grades.patchMaster, done: e.grades.patchMaster.tried }}
                            title={e.grades.patchMaster ? `Tried ${e.grades.patchMaster.tried} of ${e.grades.patchMaster.total} patches · ${e.grades.patchMaster.totalTries} tries${
                              e.grades.patchMaster.avgBestMatch !== null ? ` · avg best match ${e.grades.patchMaster.avgBestMatch}%` : ''
                            }` : 'Patch Master'}
                          />
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              onReview(order, pos);
                            }}
                            disabled={!e.patchParams}
                            title={e.patchParams ? 'Load this student’s patch onto the synth' : 'This code has no patch saved in it'}
                            className="justify-self-end px-1.5 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] flex items-center gap-1 disabled:opacity-40"
                          >
                            <Headphones className="w-3 h-3" /> Hear
                          </button>
                        </div>
                        {open && (
                          <div className="px-4 pb-3 pt-1 space-y-2 bg-white/[0.02]">
                            <div className="text-[11px] text-slate-500">
                              {s.assignmentCode}
                              {s.assignedTasks?.length ? ` · ${s.assignedTasks.length} assigned tasks` : ` · all ${ALL_TASKS.length} tasks`}
                              {s.timestamp ? ` · submitted ${formatDate(s.timestamp)}` : ''}
                            </div>
                            {e.flags.length > 0 && (
                              <ul className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-1 space-y-0.5">
                                {e.flags.map((f) => (
                                  <li key={f}>⚑ {f}</li>
                                ))}
                              </ul>
                            )}
                            <QuestBoxes
                              completedTasks={s.completedTasks}
                              assignedTasks={s.assignedTasks}
                              briefs={s.briefs}
                              learn={s.learn}
                              learnAssigned={s.learnAssigned}
                              gradeRule={s.gradeRule ?? 1}
                              soundtrap={s.soundtrap}
                              retro={s.retro}
                              onPlay={onPlayBrief}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

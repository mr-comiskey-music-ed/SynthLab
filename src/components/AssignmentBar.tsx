import React from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { BriefWork, StudentSubmission } from '../types';
import { ALL_TASKS, gradedTaskIds, isTaskFinished, questNeed } from '../utils/taskCatalog';
import { learnSummary } from '../utils/learnProgress';
import { Category, QUEST_ORDER, assignedQuests } from './ModeChallenges';

/**
 * The slim step bar under the header, shown only when an assignment link picked tasks from two or more quests.
 * One chip per assigned quest (ticked when all its assigned tasks are done), then Turn In. The Next button always
 * goes to the next unfinished assigned quest, never to a default page. Same idea as MixerLab's and PianoLab's bars.
 */
interface AssignmentBarProps {
  title: string;
  assignedTasks: string[];
  completedTasks: StudentSubmission['completedTasks'];
  briefWork: Record<string, BriefWork>;
  /** The quest on screen, 'learn' on Learn, 'turnin' on the Turn In tab, or null anywhere else. */
  here: Category | 'learn' | 'turnin' | null;
  /** Learn is a required first step (`&learn=1`). */
  learnAssigned?: boolean;
  onOpenLearn?: () => void;
  onOpenQuest: (c: Category) => void;
  onOpenTurnIn: () => void;
}

export const AssignmentBar: React.FC<AssignmentBarProps> = ({ title, assignedTasks, completedTasks, briefWork, here, onOpenQuest, onOpenTurnIn, learnAssigned = false, onOpenLearn }) => {
  const quests = assignedQuests(assignedTasks);
  // Shown when the link has 2+ steps before Turn In (Learn counts as one).
  if (!assignedTasks.length || quests.length + (learnAssigned ? 1 : 0) < 2) return null;

  const graded = new Set(gradedTaskIds(assignedTasks));
  const done = new Set([...completedTasks.filter(isTaskFinished).map((t) => t.taskId), ...Object.keys(briefWork)]);
  const learn = learnSummary();
  const steps: { id: Category | 'learn'; label: string; done: boolean; count: string }[] = [
    ...(learnAssigned ? [{ id: 'learn' as const, label: 'Learn', done: learn.total > 0 && learn.done >= learn.total, count: `${learn.done}/${learn.total}` }] : []),
    ...quests.map((id) => {
      const q = QUEST_ORDER.find((x) => x.id === id)!;
      const tasks = ALL_TASKS.filter((t) => t.category === q.category && graded.has(t.id));
      const n = tasks.filter((t) => done.has(t.id)).length;
      const need = questNeed(q.category, tasks.length);
      return { id, label: q.short, done: n >= need, count: `${Math.min(n, need)}/${need}` };
    }),
  ];
  const open = (id: Category | 'learn') => (id === 'learn' ? onOpenLearn?.() : onOpenQuest(id));

  const hereIdx = here === 'turnin' ? steps.length : steps.findIndex((s) => s.id === here);
  // Next = the first unfinished quest after this one, else an earlier one that was skipped, else Turn In. Off the path (Learn, Playground): the first
  // unfinished quest. On Turn In: back to an unfinished quest, if any.
  const other = steps.find((s, i) => !s.done && i !== hereIdx);
  const after = here === 'turnin' || hereIdx < 0 ? other : steps.slice(hereIdx + 1).find((s) => !s.done) ?? other;
  const next = after ?? (here === 'turnin' ? null : 'turnin');
  // Bright when the quest on screen is finished (pulses) or the student is somewhere off the path (Learn, Playground).
  const pulse = hereIdx >= 0 && hereIdx < steps.length && steps[hereIdx].done;
  const bright = pulse || hereIdx < 0;
  const stepNo = hereIdx >= 0 ? hereIdx + 1 : null;
  const total = steps.length + 1;
  const hereLabel = here === 'turnin' ? 'Turn In' : steps[hereIdx]?.label;

  const chip = (key: string, label: string, isHere: boolean, isDone: boolean, onClick: () => void, extra?: string) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      aria-current={isHere ? 'step' : undefined}
      className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
        isHere
          ? 'bg-slate-200 text-slate-950'
          : isDone
            ? 'text-emerald-300 border border-emerald-400/35 hover:bg-white/5'
            : 'text-slate-400 border border-white/15 hover:text-slate-200 hover:bg-white/5'
      }`}
    >
      {isDone && <Check className="w-3 h-3" aria-label="done" />}
      {label}
      {extra && !isDone && <span className="font-semibold opacity-70">{extra}</span>}
    </button>
  );

  return (
    <div className="md:sticky top-[70px] z-40 bg-[#0f141c] border-b border-white/10 px-4 py-1.5" data-testid="assignment-bar">
      <div className="max-w-7xl mx-auto flex items-center gap-2">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400 shrink-0 hidden sm:inline">Assignment</span>
        <span className="text-[11px] font-mono text-slate-300 truncate max-w-[10rem] hidden sm:inline" title={title}>
          {title}
        </span>
        {/* Phones: just "Step 2 of 4: Synth Doctor". */}
        <span className="text-[11px] font-mono text-slate-300 sm:hidden truncate">
          {stepNo ? `Step ${stepNo} of ${total}: ${hereLabel}` : `${total} steps`}
        </span>
        <div className="hidden sm:flex items-center gap-1 overflow-x-auto scrollbar-none">
          {steps.map((s, i) => (
            <React.Fragment key={s.id}>
              {i > 0 && <span className="text-slate-600 text-xs" aria-hidden="true">›</span>}
              {chip(s.id, s.label, here === s.id, s.done, () => open(s.id), s.count)}
            </React.Fragment>
          ))}
          <span className="text-slate-600 text-xs" aria-hidden="true">›</span>
          {chip('turnin', 'Turn In', here === 'turnin', false, onOpenTurnIn)}
        </div>
        <span className="flex-1" />
        {next && (
          <button
            type="button"
            onClick={() => (next === 'turnin' ? onOpenTurnIn() : open(next.id))}
            className={`px-3 py-1 rounded-md text-[11px] font-mono font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              bright ? `bg-slate-100 hover:bg-white text-slate-950 ${pulse ? 'motion-safe:animate-pulse' : ''}` : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
          >
            Next: {next === 'turnin' ? 'Turn In' : next.label} <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

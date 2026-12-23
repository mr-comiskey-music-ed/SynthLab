import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS, BLIND_TEST_CHALLENGES } from './presets';
import { SOUND_BRIEFS } from './briefs';
import { MY_PRESET_SLOTS } from './myPresets';

/**
 * Every gradeable task in the lab, in one place. Submission codes only carry
 * task IDs and scores; titles and categories are rebuilt from this list.
 */

export type TaskCategory = 'Patch Matcher' | 'Synth Doctor' | 'Blind Ear Test' | 'Sound Design' | 'My Presets';

export interface TaskInfo {
  id: string;
  title: string; // same wording the Challenges tab records
  shortTitle: string;
  category: TaskCategory;
}

export const TASK_CATEGORIES: TaskCategory[] = ['Blind Ear Test', 'Synth Doctor', 'My Presets', 'Sound Design', 'Patch Matcher'];

const TASKS_UNSORTED: TaskInfo[] = [
  ...PATCH_MATCHER_CHALLENGES.map((c) => ({
    id: c.id,
    title: `Patch Matcher: ${c.title}`,
    shortTitle: c.title,
    category: 'Patch Matcher' as const,
  })),
  ...SYNTH_DOCTOR_TICKETS.map((t) => ({
    id: t.id,
    title: `Synth Doctor: #${t.ticketNumber} ${t.title}`,
    shortTitle: `#${t.ticketNumber} ${t.title}`,
    category: 'Synth Doctor' as const,
  })),
  ...BLIND_TEST_CHALLENGES.map((b) => ({
    id: b.id,
    title: `Blind Ear Test: ${b.question}`,
    shortTitle: b.question,
    category: 'Blind Ear Test' as const,
  })),
  ...SOUND_BRIEFS.map((b) => ({
    id: b.id,
    title: `Sound Design: ${b.title}`,
    shortTitle: `${b.title} (${b.kind})`,
    category: 'Sound Design' as const,
  })),
  ...MY_PRESET_SLOTS.map((s) => ({
    id: s.id,
    title: `My Presets: ${s.title}`,
    shortTitle: s.title,
    category: 'My Presets' as const,
  })),
];

/** Listed in quest order: Ear Training, Synth Doctor, My Presets, Sound Design, Patch Master. */
export const ALL_TASKS: TaskInfo[] = [...TASKS_UNSORTED].sort(
  (a, b) => TASK_CATEGORIES.indexOf(a.category) - TASK_CATEGORIES.indexOf(b.category)
);

/** With no assignment, the grade is the average across all tasks. */
export const TOTAL_TASK_COUNT = ALL_TASKS.length;

const BY_ID = new Map(ALL_TASKS.map((t) => [t.id, t]));

export function taskInfo(id: string): TaskInfo | undefined {
  return BY_ID.get(id);
}

export function taskTitle(id: string): string {
  return BY_ID.get(id)?.title ?? id;
}

/** Keep only real task IDs, in Challenges-tab order, without repeats. */
export function cleanTaskList(ids: string[] | undefined | null): string[] {
  const wanted = new Set((ids || []).map((s) => s.trim()));
  return ALL_TASKS.filter((t) => wanted.has(t.id)).map((t) => t.id);
}

/** The tasks a grade is out of: the assigned ones, or every task when nothing was assigned. */
export function gradedTaskIds(assigned?: string[]): string[] {
  return assigned && assigned.length ? assigned : ALL_TASKS.map((t) => t.id);
}

export interface DoneTask {
  taskId: string;
  score: number;
  /** Patch Master only: how many times the student pressed Test Match. */
  tries?: number;
}

export interface MainGrade {
  /** Average on the tasks done (0-100), or null when none are done yet. Unfinished tasks never pull it down. */
  score: number | null;
  done: number;
  total: number;
}

/** Best match % that earns the full "score" half of a Patch Master patch. */
export const PATCH_MASTER_FULL_MATCH = 85;

/**
 * Points for one Patch Master patch (0-100): 50 for trying it, plus up to 50 from
 * the best match score, scaled so a best match of 85% or more earns all 50.
 */
export function patchMasterPoints(best: number | undefined): number {
  if (best === undefined) return 0;
  return 50 + 50 * Math.min(1, Math.max(0, best) / PATCH_MASTER_FULL_MATCH);
}

/**
 * Points for one Ear Training question: 50 for answering, 50 more for hearing it right. The code keeps the
 * plain right (100) or wrong (0), so older codes get the same points.
 */
export const earPoints = (raw: number): number => 50 + Math.min(100, Math.max(0, raw)) / 2;

/** What one finished task is worth (0-100), whatever kind it is. */
export function taskPoints(t: DoneTask): number {
  const cat = taskInfo(t.taskId)?.category;
  return cat === 'Blind Ear Test' ? earPoints(t.score) : cat === 'Patch Matcher' ? patchMasterPoints(t.score) : t.score || 0;
}

export interface PatchMasterGrade {
  /** Average of patchMasterPoints over the patches tried, or null when none are. */
  score: number | null;
  tried: number;
  total: number;
  avgBestMatch: number | null; // average best match % of the patches tried
  totalTries: number;
}

/** How many Sound Design Briefs a student must turn in to finish that quest. */
export const DESIGN_REQUIRED = 4;

/** Sound Design Briefs are graded by the teacher's ear; the app only counts what was turned in. */
export interface DesignProgress {
  submitted: number;
  total: number;
}

export interface Grades {
  /** A/B Ear Training + Synth Doctor combined (the headline score in codes and the batch view). Null when none were assigned. */
  main: MainGrade | null;
  /** The same two quests shown separately on the grade report. Null when none were assigned. */
  ear: MainGrade | null;
  doctor: MainGrade | null;
  /** Patch Master: half for trying, half from match scores. Null when none were assigned. */
  patchMaster: PatchMasterGrade | null;
  /** Sound Design Briefs turned in. Null when none were assigned. */
  design: DesignProgress | null;
  /** My Presets turned in. Null when none were assigned. */
  myPresets: DesignProgress | null;
}

export const isPatchMaster = (id: string) => taskInfo(id)?.category === 'Patch Matcher';
export const isDesignBrief = (id: string) => taskInfo(id)?.category === 'Sound Design';
export const isMyPreset = (id: string) => taskInfo(id)?.category === 'My Presets';
/** Creative tasks: saved sounds the teacher grades by ear. */
export const isByEar = (id: string) => isDesignBrief(id) || isMyPreset(id);

/**
 * Grades on the assigned tasks (or all tasks when nothing was assigned). Every % is the average of the
 * tasks done; how much is done is shown beside it ("3/10 done"), so unfinished work never counts as 0.
 *  - Ear + Doctor grade: Ear Training answers are 50 for answering plus 50 for hearing it right; a fixed
 *    Synth Doctor ticket is 100 minus its clues.
 *  - Patch Master grade: 50 points for trying a patch plus up to 50 more from the best match (85%+ = full points).
 *  - Sound Design: briefs turned in, out of the 4 required (the teacher grades them by ear).
 * Tasks done outside the assignment are shown but don't change any grade.
 */
export function gradesFor(tasks: DoneTask[], assigned?: string[]): Grades {
  const graded = gradedTaskIds(assigned);
  const byId = new Map(tasks.map((t) => [t.taskId, t]));
  const mainIds = graded.filter((id) => !isPatchMaster(id) && !isByEar(id));
  const briefIds = graded.filter(isDesignBrief);
  const myIds = graded.filter(isMyPreset);
  const pmIds = graded.filter(isPatchMaster);

  const part = (ids: string[]): MainGrade | null => {
    if (!ids.length) return null;
    const done = ids.filter((id) => byId.has(id));
    const sum = done.reduce((s, id) => s + taskPoints(byId.get(id)!), 0);
    return { score: done.length ? Math.round(sum / done.length) : null, done: done.length, total: ids.length };
  };
  const main = part(mainIds);
  const ear = part(mainIds.filter((id) => taskInfo(id)?.category === 'Blind Ear Test'));
  const doctor = part(mainIds.filter((id) => taskInfo(id)?.category === 'Synth Doctor'));

  let patchMaster: PatchMasterGrade | null = null;
  if (pmIds.length) {
    const tried = pmIds.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
    patchMaster = {
      score: tried.length ? Math.round(tried.reduce((s, t) => s + patchMasterPoints(t.score), 0) / tried.length) : null,
      tried: tried.length,
      total: pmIds.length,
      avgBestMatch: tried.length ? Math.round(tried.reduce((s, t) => s + t.score, 0) / tried.length) : null,
      totalTries: tried.reduce((s, t) => s + (t.tries || 1), 0),
    };
  }
  const designNeeded = Math.min(DESIGN_REQUIRED, briefIds.length);
  const design = briefIds.length
    ? { submitted: Math.min(designNeeded, briefIds.filter((id) => byId.has(id)).length), total: designNeeded }
    : null;
  const myPresets = myIds.length ? { submitted: myIds.filter((id) => byId.has(id)).length, total: myIds.length } : null;
  return { main, ear, doctor, patchMaster, design, myPresets };
}

/** The headline number kept on a submission: the Ear + Doctor grade, or the Patch Master grade if that's all that was assigned. */
export function headlineScore(g: Grades): number {
  return g.main?.score ?? g.patchMaster?.score ?? 0;
}

/** How many of the graded tasks are done. */
export function gradedDoneCount(tasks: { taskId: string }[], assigned?: string[]): number {
  const set = new Set(gradedTaskIds(assigned));
  return tasks.filter((t) => set.has(t.taskId)).length;
}

export function letterGrade(pct: number): string {
  return pct >= 90 ? 'A' : pct >= 80 ? 'B' : pct >= 70 ? 'C' : pct >= 60 ? 'D' : 'F';
}

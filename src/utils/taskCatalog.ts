import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS, BLIND_TEST_CHALLENGES } from './presets';
import { SOUND_BRIEFS } from './briefs';
import { MY_PRESET_SLOTS } from './myPresets';
import { scorePatch } from './patchScore';
import { MATCH_SCORE } from './nearMiss';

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
  /** Patch Master only: submissions made (2 = final). */
  tries?: number;
  /** Patch Master only: match % at the first check, once the final submission is in. */
  first?: number;
  /** Patch Master only: which parts the check said to listen for (so a reload doesn't lose them). */
  tips?: string[];
}

export interface MainGrade {
  /** Average on the tasks done (0-100), or null when none are done yet. Unfinished tasks never pull it down. */
  score: number | null;
  done: number;
  total: number;
}

/**
 * Patch Master grading rules. Codes carry the rule they were made under, so a code that was already
 * turned in keeps the grade it had.
 *   1 (codes without a mark): 50 for trying + 50 x best match / 85. Doing nothing scored about 81%.
 *   2: 50 for a real try + up to 50 for how far the student got from the starting sound to a match (80%).
 */
export const PATCH_GRADE_RULE = 2;
/** Best match % that earns all the points for a patch: the same score the quest calls a match. */
export const PATCH_MASTER_FULL_MATCH = MATCH_SCORE;
const OLD_FULL_MATCH = 85;
/** Settings a student has to really change before a Patch Master try counts. */
export const PATCH_MIN_CHANGES = 2;
/** One line about the grade, used wherever it's explained. */
export const PATCH_GRADE_NOTE = `50% for really trying, 50% for how close you get (a ${PATCH_MASTER_FULL_MATCH}% match or better = full points). Changes after the first check count for ¾`;
/** After the first check, changes count at this share: ¾ of the points gained (or lost). Same rule as 3D Mix Lab. */
export const KEEP_WORKING_SHARE = 0.75;

/** The match score each patch has before anything is touched. */
const PATCH_START = new Map(PATCH_MATCHER_CHALLENGES.map((c) => [c.id, scorePatch(c.startParams, c).score]));

/** Points for one Patch Master patch (0-100). */
export function patchMasterPoints(id: string, best: number | undefined, rule: number = PATCH_GRADE_RULE): number {
  if (best === undefined) return 0;
  if (rule < 2) return 50 + 50 * Math.min(1, Math.max(0, best) / OLD_FULL_MATCH);
  const start = PATCH_START.get(id) ?? 0;
  return 50 + 50 * Math.min(1, Math.max(0, best - start) / (PATCH_MASTER_FULL_MATCH - start));
}

/** Points for a student's Patch Master work: the first check, plus ¾ of what the final submission gained or lost. */
export function patchTaskPoints(t: DoneTask, rule: number = PATCH_GRADE_RULE): number {
  const now = patchMasterPoints(t.taskId, t.score, rule);
  if (t.first === undefined) return now;
  const first = patchMasterPoints(t.taskId, t.first, rule);
  return first + KEEP_WORKING_SHARE * (now - first);
}

/** A patch is locked after the final submission, or right away when the first check is already a match (full points). */
export const patchLocked = (t: { score: number; tries?: number } | undefined): boolean =>
  !!t && ((t.tries ?? 1) >= 2 || t.score >= PATCH_MASTER_FULL_MATCH);

/** Whether a task needs nothing more from the student: a patch that has only had its first check is still open. */
export const isTaskFinished = (t: { taskId: string; score: number; tries?: number }): boolean => !isPatchMaster(t.taskId) || patchLocked(t);

/** What a Patch Master submission does to the student's record: the first one, then the final one, then nothing. */
export function submitPatch<T extends DoneTask>(old: T | undefined, now: T): T {
  if (!old) return { ...now, tries: 1 };
  return patchLocked(old) ? old : { ...now, tries: 2, first: old.score };
}

/** Points for answering an Ear Training question, right or wrong (Miles' call, Dec 2026; it was 50 for a day). */
export const EAR_FLOOR = 25;
/**
 * Points for one Ear Training question: 25 for answering, 75 more for hearing it right. The code keeps the
 * plain right (100) or wrong (0), so older codes get the same points.
 */
export const earPoints = (raw: number): number => EAR_FLOOR + ((100 - EAR_FLOOR) * Math.min(100, Math.max(0, raw))) / 100;

export interface PatchMasterGrade {
  /** Average of patchMasterPoints over the patches tried, or null when none are. */
  score: number | null;
  tried: number;
  total: number;
  /** Checked once, still waiting for the final submission. */
  open: number;
  avgBestMatch: number | null; // average best match % of the patches tried
  totalTries: number;
}

/** How many Sound Design Briefs a student must turn in to finish that quest. */
export const DESIGN_REQUIRED = 4;

/** How many of a quest's `picked` tasks finish it: all of them, except Sound Design (any 4). */
export const questNeed = (cat: TaskCategory, picked: number) => (cat === 'Sound Design' ? Math.min(DESIGN_REQUIRED, picked) : picked);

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
  /** Patch Master: half for trying, half for how close they got. Null when none were assigned. */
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
 * tasks done; how much is done is shown beside it ("3/10"), so unfinished work never counts as 0.
 *  - Ear + Doctor grade: Ear Training answers are 25 for answering plus 75 for hearing it right; a fixed
 *    Synth Doctor ticket is 100 minus its clues.
 *  - Patch Master grade: average of patchTaskPoints over the patches tried.
 *  - Sound Design: briefs turned in, out of the 4 required (the teacher grades them by ear).
 * Tasks done outside the assignment are shown but don't change any grade.
 */
export function gradesFor(tasks: DoneTask[], assigned?: string[], patchRule: number = PATCH_GRADE_RULE): Grades {
  const graded = gradedTaskIds(assigned);
  const byId = new Map(tasks.map((t) => [t.taskId, t]));
  const mainIds = graded.filter((id) => !isPatchMaster(id) && !isByEar(id));
  const briefIds = graded.filter(isDesignBrief);
  const myIds = graded.filter(isMyPreset);
  const pmIds = graded.filter(isPatchMaster);

  const part = (ids: string[]): MainGrade | null => {
    if (!ids.length) return null;
    const done = ids.filter((id) => byId.has(id));
    const points = (id: string) => {
      const raw = byId.get(id)!.score || 0;
      return taskInfo(id)?.category === 'Blind Ear Test' ? earPoints(raw) : raw;
    };
    const sum = done.reduce((s, id) => s + points(id), 0);
    return { score: done.length ? Math.round(sum / done.length) : null, done: done.length, total: ids.length };
  };
  const main = part(mainIds);
  const ear = part(mainIds.filter((id) => taskInfo(id)?.category === 'Blind Ear Test'));
  const doctor = part(mainIds.filter((id) => taskInfo(id)?.category === 'Synth Doctor'));

  let patchMaster: PatchMasterGrade | null = null;
  if (pmIds.length) {
    const tried = pmIds.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
    patchMaster = {
      score: tried.length ? Math.round(tried.reduce((s, t) => s + patchTaskPoints(t, patchRule), 0) / tried.length) : null,
      tried: tried.length,
      open: tried.filter((t) => !patchLocked(t)).length,
      total: pmIds.length,
      avgBestMatch: tried.length ? Math.round(tried.reduce((s, t) => s + t.score, 0) / tried.length) : null,
      totalTries: tried.reduce((s, t) => s + (t.tries || 1), 0),
    };
  }
  const designNeeded = questNeed('Sound Design', briefIds.length);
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

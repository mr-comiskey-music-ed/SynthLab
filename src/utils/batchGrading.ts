import { StudentSubmission, SynthParams } from '../types';
import { decodeSubmissionForGrading } from './submissionCodec';
import { nearbyName } from './nearbyName';
import { ALL_TASKS, TASK_CATEGORIES, TaskCategory, letterGrade, taskInfo, gradedTaskIds, gradedDoneCount, gradesFor, Grades, isDesignBrief, isMyPreset, isByEar, earPoints } from './taskCatalog';

/** A Patch Matcher score under this counts as "lost points" in class patterns. */
export const STRUGGLE_THRESHOLD = 70;

export interface CategorySummary {
  done: number;
  total: number;
  average: number; // average score of the tasks this student did in the category
}

export interface BatchEntry {
  id: number;
  submission: StudentSubmission;
  patchParams?: SynthParams;
  grades: Grades;
  /** Letter for the Ear Training + Synth Doctor grade; '' when not assigned. */
  letter: string;
  categories: Record<TaskCategory, CategorySummary>;
  /** True when the same student name appears with more than one different code. */
  hasMultipleSubmissions: boolean;
  /** Things worth a second look (teacher only), in plain words. Empty when nothing stands out. */
  flags: string[];
}

export interface BatchParseResult {
  entries: BatchEntry[];
  unreadable: string[]; // the name on that line, or a short preview of the code
  duplicatesRemoved: number;
}

// New codes are <compressed>.<checksum>; older codes are one long base64 run.
const LOOKS_LIKE_CODE = /^[A-Za-z0-9_-]{20,}\.[a-z0-9]{1,8}$/;
const LONG_TOKEN = 30;
const CODE_CHARS = /^[A-Za-z0-9_+/=.-]+$/;
/** An attached file's name can look like a code ("Screenshot_2026-12-18.png"); it only counts if it really is one. */
const LOOKS_LIKE_FILE = /\.(png|jpe?g|gif|webp|heic|pdf|docx?|pptx?|xlsx?|txt|csv|zip|mp3|m4a|wav|aiff?|mp4|mov)$/i;
const isLink = (t: string) => /^(https?:\/\/|www\.)/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(t);

/** The possible code in one pasted word: the word itself, or the code inside a SynthLab report link. Null for anything else. */
function codeIn(word: string): string | null {
  if (isLink(word)) {
    const m = word.match(/[?&]report=([^&#]+)/);
    try {
      return m ? decodeURIComponent(m[1]) : null;
    } catch {
      return null;
    }
  }
  return CODE_CHARS.test(word) && (LOOKS_LIKE_CODE.test(word) || word.length >= LONG_TOKEN) ? word : null;
}

/** Category counts, out of the tasks this student was assigned. */
function summarize(sub: StudentSubmission): Record<TaskCategory, CategorySummary> {
  const out = {} as Record<TaskCategory, CategorySummary>;
  const graded = new Set(gradedTaskIds(sub.assignedTasks));
  for (const cat of TASK_CATEGORIES) {
    const total = ALL_TASKS.filter((t) => t.category === cat && graded.has(t.id)).length;
    const scores = sub.completedTasks
      .filter((t) => graded.has(t.taskId) && taskInfo(t.taskId)?.category === cat)
      .map((t) => (cat === 'Blind Ear Test' ? earPoints(t.score) : t.score));
    out[cat] = {
      done: scores.length,
      total,
      average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    };
  }
  return out;
}

/**
 * Pull every submission code out of pasted text (a column from Classroom or a
 * spreadsheet, one per line, comma-separated, mixed with names...), then
 * decode each one.
 */
export async function parseBatch(text: string): Promise<BatchParseResult> {
  const seen = new Set<string>();
  const jobs: { token: string; label: string }[] = [];
  // How many times each exact code was pasted: two students turning in one code looks just like this.
  const pasted = new Map<string, number>();
  const pastedBy = new Map<string, Set<string>>();
  let duplicatesRemoved = 0;

  const lines = text.split(/\r?\n/);
  const words = (line: string) => line.split(/[\s,;"'|]+/).filter(Boolean);
  const hasCode = (line: string) => words(line).some((w) => codeIn(w) !== null && !LOOKS_LIKE_FILE.test(w));
  lines.forEach((line, at) => {
    const tokens = words(line);
    const candidates = tokens.map(codeIn).filter((c): c is string => c !== null);
    if (!candidates.length) return;
    // The rest of the line, or else the nearest name above it (a pasted Classroom page), says whose code it is.
    const label = tokens.filter((t) => codeIn(t) === null && !isLink(t)).join(' ').slice(0, 40) || nearbyName(lines, at, hasCode);
    for (const token of candidates) {
      pasted.set(token, (pasted.get(token) || 0) + 1);
      if (label) pastedBy.set(token, (pastedBy.get(token) || new Set()).add(label));
      if (seen.has(token)) {
        if (!LOOKS_LIKE_FILE.test(token)) duplicatesRemoved++;
        continue;
      }
      seen.add(token);
      jobs.push({ token, label });
    }
  });

  const decoded = await Promise.all(jobs.map((j) => decodeSubmissionForGrading(j.token)));
  const unreadable: string[] = [];
  const entries: BatchEntry[] = [];
  decoded.forEach((d, i) => {
    const { token, label } = jobs[i];
    if (!d && LOOKS_LIKE_FILE.test(token)) return; // just an attachment's name
    if (!d) {
      unreadable.push(label || `code starting ${token.slice(0, 10)}… ending …${token.slice(-6)}`);
      return;
    }
    const { submission, patchParams } = d.decoded;
    const flags: string[] = [];
    if (d.edited) flags.push('Edited or damaged: this code fails its check, so it may have been changed by hand');
    const times = pasted.get(token) || 1;
    const by = [...(pastedBy.get(token) || [])];
    if (times > 1)
      flags.push(
        `This exact code was pasted ${times} times${by.length > 1 ? ` (next to ${by.join(' and ')})` : ''}: two students may have turned in the same code`
      );
    if (submission.restoredFrom) flags.push(`Brought in from ${submission.restoredFrom}'s code`);
    entries.push({
      id: entries.length,
      submission,
      patchParams,
      grades: gradesFor(submission.completedTasks, submission.assignedTasks),
      letter: '',
      categories: summarize(submission),
      hasMultipleSubmissions: false,
      flags,
    });
  });

  for (const e of entries) e.letter = e.grades.main?.score != null ? letterGrade(e.grades.main.score) : '';

  const nameCounts = new Map<string, number>();
  const key = (e: BatchEntry) => e.submission.studentName.trim().toLowerCase();
  for (const e of entries) nameCounts.set(key(e), (nameCounts.get(key(e)) || 0) + 1);
  for (const e of entries) e.hasMultipleSubmissions = key(e) !== '' && (nameCounts.get(key(e)) || 0) > 1;
  for (const e of entries) if (e.hasMultipleSubmissions) e.flags.push('More than one code with this name');

  // The same work under two different names (saved sounds, patch and scores all match).
  const work = new Map<string, BatchEntry[]>();
  for (const e of entries) {
    const s = e.submission;
    const hasOwnWork = Object.keys(s.briefs ?? {}).length > 0;
    if (!hasOwnWork) continue; // scores alone can match honestly
    const sig = JSON.stringify([
      [...s.completedTasks].map((t) => [t.taskId, t.score, t.tries ?? 0]).sort(),
      Object.entries(s.briefs ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([id, w]) => [id, w.params]),
    ]);
    work.set(sig, [...(work.get(sig) || []), e]);
  }
  for (const group of work.values()) {
    for (const e of group) {
      const others = group.filter((o) => key(o) !== key(e)).map((o) => o.submission.studentName || 'Unnamed student');
      if (others.length) e.flags.push(`Same saved sounds and scores as ${[...new Set(others)].join(', ')}`);
    }
  }

  return { entries, unreadable, duplicatesRemoved };
}

export interface ClassPattern {
  taskId: string;
  title: string;
  category: TaskCategory;
  attempted: number;
  struggled: number; // attempted but wrong / not fixed / under the threshold
}

/** Tasks ranked by how many of the students who tried them lost points. */
export function classPatterns(entries: BatchEntry[]): ClassPattern[] {
  // Sound Design Briefs are graded by ear, so they never count as "lost points".
  return ALL_TASKS.filter((t) => !isByEar(t.id)).map((t) => {
    let attempted = 0;
    let struggled = 0;
    for (const e of entries) {
      if (!gradedTaskIds(e.submission.assignedTasks).includes(t.id)) continue;
      const done = e.submission.completedTasks.find((c) => c.taskId === t.id);
      if (!done) continue;
      attempted++;
      if (done.score < STRUGGLE_THRESHOLD) struggled++;
    }
    return { taskId: t.id, title: t.shortTitle, category: t.category, attempted, struggled };
  })
    .filter((p) => p.struggled > 0)
    .sort((a, b) => b.struggled / b.attempted - a.struggled / a.attempted || b.struggled - a.struggled);
}

/** Assigned tasks the fewest students attempted. */
export function leastAttempted(
  entries: BatchEntry[]
): { title: string; category: TaskCategory; attempted: number; assignedTo: number }[] {
  return ALL_TASKS.map((t) => {
    const assigned = entries.filter((e) => gradedTaskIds(e.submission.assignedTasks).includes(t.id));
    return {
      title: t.shortTitle,
      category: t.category,
      assignedTo: assigned.length,
      attempted: assigned.filter((e) => e.submission.completedTasks.some((c) => c.taskId === t.id)).length,
    };
  })
    .filter((t) => t.assignedTo > 0 && t.attempted < t.assignedTo)
    .sort((a, b) => a.attempted / a.assignedTo - b.attempted / b.assignedTo);
}

/** "12/15": assigned tasks done, out of assigned (or all tasks). */
export function doneLabel(s: StudentSubmission): string {
  return `${gradedDoneCount(s.completedTasks, s.assignedTasks)}/${gradedTaskIds(s.assignedTasks).length}`;
}

export function formatDate(ms: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Gradebook CSV, downloaded straight to the teacher's computer. */
export function downloadBatchCsv(entries: BatchEntry[]) {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Student', 'Assignment', 'Submitted',
    'Ear + Doctor Done', "Ear + Doctor Grade % (on what's done)", 'Ear + Doctor Letter',
    'Patch Master Tried', "Patch Master Grade % (on what's tried)", 'Patch Master Avg Best Match', 'Patch Master Total Tries',
    'Sound Design Turned In', 'Sound Design Grade (by ear)',
    'My Presets Turned In', 'My Presets Grade (by ear)',
    'Assigned Tasks Done',
    'Learn Steps Done',
    'Soundtrap Guide Steps (optional)',
    'Retro Synth Guide Steps (optional)',
    ...TASK_CATEGORIES.flatMap((c) => [`${c} Done`, `${c} Avg`]),
    ...ALL_TASKS.map((t) => t.title),
    'Flags',
  ];
  const rows = entries.map((e) => {
    const s = e.submission;
    return [
      s.studentName,
      s.assignmentCode,
      s.timestamp ? new Date(s.timestamp).toISOString().slice(0, 16).replace('T', ' ') : '',
      e.grades.main ? `${e.grades.main.done} of ${e.grades.main.total}` : 'N/A',
      e.grades.main ? e.grades.main.score ?? '' : 'N/A',
      e.grades.main ? e.letter : 'N/A',
      e.grades.patchMaster ? `${e.grades.patchMaster.tried} of ${e.grades.patchMaster.total}` : 'N/A',
      e.grades.patchMaster ? e.grades.patchMaster.score ?? '' : 'N/A',
      e.grades.patchMaster?.avgBestMatch ?? '',
      e.grades.patchMaster?.totalTries ?? '',
      e.grades.design ? `${e.grades.design.submitted} of ${e.grades.design.total}` : 'N/A',
      '', // left blank for the teacher
      e.grades.myPresets ? `${e.grades.myPresets.submitted} of ${e.grades.myPresets.total}` : 'N/A',
      '',
      doneLabel(s).replace('/', ' of '),
      (s.learn ? `${s.learn.done} of ${s.learn.total}` : 'not recorded') + (s.learnAssigned ? ' (assigned)' : ''),
      s.soundtrap ? `${s.soundtrap.done} of ${s.soundtrap.total}` : '',
      s.retro ? `${s.retro.done} of ${s.retro.total}` : '',
      ...TASK_CATEGORIES.flatMap((c) => [
        `${e.categories[c].done} of ${e.categories[c].total}`,
        e.categories[c].done ? e.categories[c].average : '',
      ]),
      // blank = not done; "–" = not part of this student's assignment
      ...ALL_TASKS.map((t) => {
        if (!gradedTaskIds(s.assignedTasks).includes(t.id)) return '–';
        const done = s.completedTasks.find((c) => c.taskId === t.id);
        if (!done) return '';
        if (isMyPreset(t.id)) return `turned in${s.briefs?.[t.id]?.name ? `: ${s.briefs[t.id].name}` : ''}`;
        return isDesignBrief(t.id) ? `turned in${s.briefs?.[t.id]?.hints ? ` (${s.briefs[t.id].hints} hints)` : ''}` : t.category === 'Blind Ear Test' ? earPoints(done.score) : done.score;
      }),
      e.flags.join('; '),
    ].map(esc).join(',');
  });
  const blob = new Blob([[header.map(esc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `synthlab-grades-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

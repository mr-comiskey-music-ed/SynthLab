import { StudentSubmission, SynthParams } from '../types';
import { DecodedSubmission, decodeSubmissionForGrading, peekBrokenCode } from './submissionCodec';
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

// New codes are <compressed>.<checksum>; older codes are one long base64 run.
const CODE = /[A-Za-z0-9_-]{20,}\.[a-z0-9]{1,8}(?![A-Za-z0-9])/;
const LONG_RUN = 30;
/** A code pasted from email can be wrapped over this many lines. */
const MAX_PIECES = 60;

/** Lines Classroom puts around a code. Never a student's name. */
const NOT_A_NAME = /^(turned in|handed in|graded|returned|missing|assigned|resubmitted|done late|no attachments|(add )?private comment|class comment|pdf|code)\b/i;

/** Dates and times on those lines ("Dec 18, 9:41 AM"), which aren't part of a name either. */
const DATE_OR_TIME = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(,? \d{4})?\b|\b\d{1,2}:\d{2}(\s*[ap]\.?m\b\.?)?|\b(yesterday|today)\b/gi;

interface Piece {
  text: string;
  line: number;
}

/** Ways to read one run of characters: as it is, or without list numbers, bullets, _italics_ or "code=" stuck to it. */
const readings = (t: string): string[] => {
  const longest = t.split('=').sort((a, b) => b.length - a.length)[0];
  return [...new Set([t.match(CODE)?.[0], t, longest.match(CODE)?.[0], t.replace(/^[-_]+|[-_]+$/g, '').match(CODE)?.[0]].filter((x): x is string => !!x))];
};

/**
 * Pull every submission code out of pasted text and decode it. The text can be a column from Classroom or a
 * spreadsheet, one code per line, or a whole page with names, links and file names mixed in. Codes still
 * read when they're in brackets, quotes or **bold**, followed by a period, wrapped over several lines, or inside a
 * ?report= link. Links and file names are not reported as broken codes.
 */
export async function parseBatch(text: string): Promise<BatchParseResult> {
  const lines = text
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
    .split(/\r?\n/)
    // Keep the code out of a report link; drop every other link.
    .map((l) => l.replace(/\S*[?&]report=([^&#\s)\]}>"'”’*]+)\S*/g, ' $1 ').replace(/(?:https?:\/\/|www\.)\S+/g, ' '));

  const pieces: Piece[] = [];
  lines.forEach((l, line) => {
    for (const m of l.matchAll(/[A-Za-z0-9_\-.+/=%]+/g)) {
      const t = m[0].replace(/\.+$/, '');
      if (t) pieces.push({ text: t, line });
    }
  });

  type Found = { code: string; decoded: DecodedSubmission; edited: boolean; times: number; by: Set<string> };
  const found = new Map<string, Found>();
  const unreadable: string[] = [];
  const brokenSeen = new Set<string>();
  let duplicatesRemoved = 0;

  /** A code that passes its check wins; one that reads but fails it (changed by hand) is second best. */
  const read = async (t: string) => {
    let edited: { code: string; decoded: DecodedSubmission; edited: boolean } | null = null;
    for (const code of readings(t)) {
      const d = await decodeSubmissionForGrading(code);
      if (d && !d.edited) return { code, ...d };
      if (d) edited ??= { code, ...d };
    }
    return edited;
  };

  /** The words around a code that can't be read: its own line, or a line just above (Classroom puts the name there, then "Turned in" and the date). */
  const labelFor = (line: number) => {
    for (let l = line; l >= Math.max(0, line - 3); l--) {
      const words = lines[l]
        .replace(DATE_OR_TIME, ' ')
        .split(/[\s,;|]+/)
        .filter((w) => /\p{L}/u.test(w) && w.length < LONG_RUN)
        .join(' ')
        .trim();
      if (words && !NOT_A_NAME.test(words)) return words.slice(0, 40);
    }
    return '';
  };

  for (let i = 0; i < pieces.length; i++) {
    const first = pieces[i];
    if (first.text.length < 20) continue;
    let hit = await read(first.text);
    let used = 1;
    if ((!hit || hit.edited) && first.text.length >= LONG_RUN) {
      // Maybe it was wrapped: add the pieces after it until it makes a whole code.
      let joined = first.text;
      for (let k = 1; k < MAX_PIECES && i + k < pieces.length; k++) {
        if (pieces[i + k].line - pieces[i + k - 1].line > 1) break;
        joined += pieces[i + k].text;
        if (!/\.[a-z0-9]{1,8}$/.test(joined)) continue;
        const d = await decodeSubmissionForGrading(joined);
        if (d && !d.edited) {
          hit = { code: joined, ...d };
          used = k + 1;
          break;
        }
      }
    }
    if (hit) {
      i += used - 1;
      const label = labelFor(first.line);
      const old = found.get(hit.code);
      if (old) {
        old.times++;
        duplicatesRemoved++;
        if (label) old.by.add(label);
      } else found.set(hit.code, { ...hit, times: 1, by: new Set(label ? [label] : []) });
      continue;
    }
    if (first.text.length < LONG_RUN || brokenSeen.has(first.text)) continue;
    const peek = await peekBrokenCode(readings(first.text)[0]);
    // Not one of ours from the start? Only speak up if it's a long random-looking run (a file name or an ID isn't).
    const looksLikeCode = /^[A-Za-z0-9_\-+/=]{60,}(\.[a-z0-9]{1,8})?$/.test(first.text) && /[a-z]/.test(first.text) && /[A-Z]/.test(first.text) && /\d/.test(first.text);
    if (!peek && !looksLikeCode) continue;
    brokenSeen.add(first.text);
    unreadable.push(peek?.name || labelFor(first.line) || `code starting ${first.text.slice(0, 10)}… ending …${first.text.slice(-6)}`);
    // Skip the rest of a broken code that was wrapped over more lines.
    while (i + 1 < pieces.length && pieces[i + 1].line === pieces[i].line + 1 && pieces[i + 1].text.length >= LONG_RUN && !(await read(pieces[i + 1].text)) && !(await peekBrokenCode(pieces[i + 1].text))) i++;
  }

  const entries: BatchEntry[] = [];
  for (const { decoded, edited, times, by } of found.values()) {
    const { submission, patchParams } = decoded;
    const flags: string[] = [];
    if (edited) flags.push('Edited or damaged: this code fails its check, so it may have been changed by hand');
    if (times > 1)
      flags.push(
        by.size === 1
          ? `This exact code was pasted ${times} times, each time by the name ${[...by][0]}`
          : `This exact code was pasted ${times} times${by.size > 1 ? ` (next to ${[...by].join(' and ')})` : ''}: two students may have turned in the same code`
      );
    if (submission.restoredFrom) flags.push(`Brought in from ${submission.restoredFrom}'s code`);
    entries.push({
      id: entries.length,
      submission,
      patchParams,
      grades: gradesFor(submission.completedTasks, submission.assignedTasks, submission.gradeRule ?? 1),
      letter: '',
      categories: summarize(submission),
      hasMultipleSubmissions: false,
      flags,
    });
  }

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
      [...s.completedTasks].map((t) => [t.taskId, t.score, t.tries ?? 0, t.first ?? null]).sort(),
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

/** Gradebook CSV, downloaded straight to the teacher's computer. Counts are "4 of 5": Sheets and Excel turn "4/5" into a date. */
export function downloadBatchCsv(entries: BatchEntry[]) {
  const esc = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+@\t\r-]/.test(s)) s = `'${s}`; // so a name can never run as a spreadsheet formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  /** Blank when nothing is done yet; N/A when it wasn't assigned. */
  const pct = (g: { score: number | null } | null) => (g ? g.score ?? '' : 'N/A');
  const header = [
    'Student', 'Assignment', 'Submitted',
    'Ear Training Grade %', 'Synth Doctor Grade %',
    'Ear + Doctor Grade', 'Ear + Doctor Letter',
    'Patch Master Grade %', 'Patch Master Tried', 'Patch Master Avg Match', 'Patch Master Submissions',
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
      pct(e.grades.ear),
      pct(e.grades.doctor),
      pct(e.grades.main),
      e.letter || (e.grades.main ? '' : 'N/A'),
      pct(e.grades.patchMaster),
      e.grades.patchMaster ? `${e.grades.patchMaster.tried} of ${e.grades.patchMaster.total}` : 'N/A',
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
        if (isDesignBrief(t.id)) return `turned in${s.briefs?.[t.id]?.hints ? ` (${s.briefs[t.id].hints} hints)` : ''}`;
        return t.category === 'Blind Ear Test' ? earPoints(done.score) : done.score;
      }),
      e.flags.join('; '),
    ].map(esc).join(',');
  });
  const blob = new Blob(['\uFEFF' + [header.map(esc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `synthlab-grades-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

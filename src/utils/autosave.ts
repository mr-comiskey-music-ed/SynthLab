import { SynthParams, BriefWork, StudentSubmission } from '../types';
import { DEFAULT_SYNTH_PARAMS } from './presets';
import { LEARN_STEPS } from './learnSteps';
import { ST_STEPS } from './soundtrap';
import { RS_STEPS } from './retroSynth';
import { PHRASES } from './playback';
import { FIRST_CHECK_TIPS, tipText } from './patchScore';
import { taskTitle, cleanTaskList, isPatchMaster, patchLocked, patchTaskPoints } from './taskCatalog';
import { HelpUsed, cleanHelp, mergeHelp } from './helpUsed';

/**
 * Autosave: keeps a student's work in THEIR OWN browser (localStorage) so closing the tab or reloading
 * doesn't lose it. Nothing is sent anywhere, and the student's name is never saved (it lives only inside
 * the submission code). The submission code is still the only thing a student hands in.
 */

export interface WorkSnapshot {
  tasks: StudentSubmission['completedTasks'];
  briefs: Record<string, BriefWork>;
  /** Missions finished per Learn step. */
  learnDone: number[];
  /** Missions finished per Soundtrap Guide step (optional extra). */
  soundtrapDone?: number[];
  /** Missions finished per Retro Synth Guide step (optional extra). */
  retroDone?: number[];
  /** Synth Doctor clues opened and Patch Master answers revealed. */
  help?: HelpUsed;
  /** The assignment link they were working from, so reopening the site without the link still grades the right tasks. */
  assignment?: { name: string; tasks: string[]; learn?: boolean };
}

const KEY = 'synthlab:v1:autosave';
const VERSION = 1;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clampNum = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);

// ---------- Cleaning (anything read back from storage is checked before it is used) ----------
const WAVES = ['sine', 'triangle', 'sawtooth', 'square', 'noise'];
const LFO_WAVES = ['sine', 'triangle', 'sawtooth', 'square'];
const LFO_DESTS = ['pitch', 'cutoff', 'pwm'];

function cleanParams(raw: unknown): SynthParams {
  const out: Record<string, unknown> = { ...DEFAULT_SYNTH_PARAMS };
  if (!isObj(raw)) return out as unknown as SynthParams;
  for (const [k, def] of Object.entries(DEFAULT_SYNTH_PARAMS)) {
    const v = raw[k];
    if (typeof def === 'number' && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  if (typeof raw.vco1Waveform === 'string' && WAVES.includes(raw.vco1Waveform)) out.vco1Waveform = raw.vco1Waveform;
  if (typeof raw.vco2Waveform === 'string' && WAVES.includes(raw.vco2Waveform)) out.vco2Waveform = raw.vco2Waveform;
  if (typeof raw.lfoWaveform === 'string' && LFO_WAVES.includes(raw.lfoWaveform)) out.lfoWaveform = raw.lfoWaveform;
  if (typeof raw.lfoDestination === 'string' && LFO_DESTS.includes(raw.lfoDestination)) out.lfoDestination = raw.lfoDestination;
  if (raw.filterRolloff === -12 || raw.filterRolloff === -24) out.filterRolloff = raw.filterRolloff;
  if (raw.voiceMode === 'poly' || raw.voiceMode === 'mono') out.voiceMode = raw.voiceMode;
  return out as unknown as SynthParams;
}

function cleanSnapshot(raw: unknown): WorkSnapshot | null {
  if (!isObj(raw)) return null;

  const tasks: WorkSnapshot['tasks'] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw.tasks)) {
    for (const t of raw.tasks) {
      if (!isObj(t) || typeof t.taskId !== 'string' || !t.taskId || seen.has(t.taskId)) continue;
      seen.add(t.taskId);
      const tries = clampNum(t.tries, 0, 1000, 0);
      tasks.push({
        taskId: t.taskId,
        taskTitle: text(t.taskTitle, 200) ?? taskTitle(t.taskId),
        score: clampNum(t.score, 0, 1000, 0),
        ...(tries ? { tries: Math.round(tries) } : {}),
        ...(typeof t.first === 'number' && Number.isFinite(t.first) ? { first: clampNum(t.first, 0, 100, 0) } : {}),
        ...(Array.isArray(t.tips) ? { tips: t.tips.filter((x: unknown): x is string => typeof x === 'string' && !!tipText(x)).slice(0, FIRST_CHECK_TIPS) } : {}),
      });
    }
  }

  const briefs: Record<string, BriefWork> = {};
  if (isObj(raw.briefs)) {
    for (const [id, w] of Object.entries(raw.briefs)) {
      if (!isObj(w)) continue;
      const phrase = typeof w.phrase === 'string' && w.phrase in PHRASES ? (w.phrase as BriefWork['phrase']) : undefined;
      const note = text(w.note, 2000);
      const name = text(w.name, 200);
      const base = text(w.base, 200);
      briefs[id] = {
        params: cleanParams(w.params),
        hints: Math.round(clampNum(w.hints, 0, 2, 0)),
        ...(note ? { note } : {}),
        ...(name ? { name } : {}),
        ...(base ? { base } : {}),
        ...(phrase ? { phrase } : {}),
      };
    }
  }

  const learnDone = LEARN_STEPS.map((s, i) =>
    Math.round(clampNum(Array.isArray(raw.learnDone) ? raw.learnDone[i] : 0, 0, s.missions.length, 0))
  );

  const soundtrapDone = ST_STEPS.map((s, i) =>
    Math.round(clampNum(Array.isArray(raw.soundtrapDone) ? raw.soundtrapDone[i] : 0, 0, s.missions.length, 0))
  );

  const retroDone = RS_STEPS.map((s, i) =>
    Math.round(clampNum(Array.isArray(raw.retroDone) ? raw.retroDone[i] : 0, 0, s.missions.length, 0))
  );

  const help = isObj(raw.help) ? cleanHelp(raw.help.clues, raw.help.revealed) : undefined;
  const picked = isObj(raw.assignment) && Array.isArray(raw.assignment.tasks) ? cleanTaskList(raw.assignment.tasks.map(String)) : [];
  const learn = isObj(raw.assignment) && raw.assignment.learn === true;
  const assignment = picked.length || learn ? { name: (isObj(raw.assignment) && text(raw.assignment.name, 120)) || 'SYNTH_LAB_01', tasks: picked, ...(learn ? { learn } : {}) } : undefined;

  return { tasks, briefs, learnDone, soundtrapDone, retroDone, ...(help ? { help } : {}), ...(assignment ? { assignment } : {}) };
}

/** Used so an empty, brand-new session never overwrites a good save. */
export const hasWork = (s: WorkSnapshot): boolean =>
  s.tasks.length > 0 ||
  Object.keys(s.briefs).length > 0 ||
  s.learnDone.some((n) => n > 0) ||
  (!!s.help && (Object.keys(s.help.clues).length > 0 || s.help.revealed.length > 0)) ||
  (s.soundtrapDone ?? []).some((n) => n > 0) ||
  (s.retroDone ?? []).some((n) => n > 0);

type Task = WorkSnapshot['tasks'][number];
/**
 * The same patch from two places. A final submission beats a first check (it can't be taken back), and of two
 * final ones the better grade counts. The two numbers of one submission always stay together.
 */
const betterPatch = (a: Task, b: Task): Task => {
  if (patchLocked(a) !== patchLocked(b)) return patchLocked(a) ? a : b;
  return patchTaskPoints(a) >= patchTaskPoints(b) ? a : b;
};
/** The same task done twice: the best score counts, and the higher number of tries. */
export function mergeTasks(base: Task[], add: Task[]): Task[] {
  const byId = new Map<string, Task>(base.map((t) => [t.taskId, t]));
  for (const t of add) {
    const old = byId.get(t.taskId);
    if (old && isPatchMaster(t.taskId) && (old.first !== undefined || t.first !== undefined)) {
      byId.set(t.taskId, betterPatch(old, t));
      continue;
    }
    byId.set(t.taskId, {
      ...(old?.tips ? { tips: old.tips } : {}),
      ...t,
      score: Math.max(t.score, old?.score ?? 0),
      ...(t.tries || old?.tries ? { tries: Math.max(t.tries ?? 0, old?.tries ?? 0) } : {}),
    });
  }
  return [...byId.values()];
}

const maxEach = (a: number[] = [], b: number[] = []) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => Math.max(a[i] ?? 0, b[i] ?? 0));

/** Two tabs' work put together. `mine` wins where both saved a sound for the same task. */
export function mergeSnapshots(other: WorkSnapshot, mine: WorkSnapshot): WorkSnapshot {
  return {
    tasks: mergeTasks(other.tasks, mine.tasks),
    briefs: { ...other.briefs, ...mine.briefs },
    learnDone: maxEach(other.learnDone, mine.learnDone),
    soundtrapDone: maxEach(other.soundtrapDone, mine.soundtrapDone),
    retroDone: maxEach(other.retroDone, mine.retroDone),
    help: mergeHelp(other.help, mine.help),
    assignment: mine.assignment ?? other.assignment,
  };
}

// ---------- Storage (every call is wrapped: storage can be blocked, full, or wiped) ----------
export function loadSaved(): { snapshot: WorkSnapshot; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    lastSeen = raw;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isObj(parsed) || parsed.v !== VERSION) return null;
    const snapshot = cleanSnapshot(parsed.data);
    if (!snapshot || !hasWork(snapshot)) return null;
    return { snapshot, savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now() };
  } catch {
    return null;
  }
}

// What this tab last saw in storage. Anything else there was written by another open tab.
let lastSeen: string | null | undefined;
let otherTab: WorkSnapshot | null = null;

/** Returns true if the save worked. If another tab has saved since, its work is kept too. */
export function writeSaved(snapshot: WorkSnapshot): boolean {
  try {
    const now = window.localStorage.getItem(KEY);
    if (now && now !== lastSeen) {
      const parsed = JSON.parse(now);
      const theirs = isObj(parsed) && parsed.v === VERSION ? cleanSnapshot(parsed.data) : null;
      if (theirs) otherTab = otherTab ? mergeSnapshots(otherTab, theirs) : theirs;
    }
    const data = otherTab ? mergeSnapshots(otherTab, snapshot) : snapshot;
    const json = JSON.stringify({ v: VERSION, savedAt: Date.now(), data });
    window.localStorage.setItem(KEY, json);
    lastSeen = json;
    return true;
  } catch {
    return false;
  }
}

export function clearSaved(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

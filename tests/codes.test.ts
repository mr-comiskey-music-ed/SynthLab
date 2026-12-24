import test from 'node:test';
import assert from 'node:assert/strict';
import { StudentSubmission } from '../src/types';
import { decodePatch, decodeSubmission, decodeSubmissionForGrading, encodePatch, encodeSubmission } from '../src/utils/submissionCodec';
import { parseBatch } from '../src/utils/batchGrading';
import { gradesFor } from '../src/utils/taskCatalog';
import { INITIAL_PRESETS, DEFAULT_SYNTH_PARAMS } from '../src/utils/presets';
import oldCodes from './fixtures/old-codes.json';

const patch = { ...DEFAULT_SYNTH_PARAMS, vco1Waveform: 'square' as const, vco1PulseWidth: 0.23, filterCutoff: 912, lfoDestination: 'cutoff' as const, voiceMode: 'mono' as const, glide: 0.12 };
const work: StudentSubmission = {
  studentName: 'Zoë D',
  assignmentCode: 'Unit 2',
  timestamp: 1_764_600_000_000,
  totalScore: 0,
  completedTasks: [
    { taskId: 'sd-1', taskTitle: '', score: 95 },
    { taskId: 'pm-flute', taskTitle: '', score: 62, tries: 3 },
    { taskId: 'my-remix-1', taskTitle: '', score: 100 }
  ],
  assignedTasks: [],
  encodedVerification: '',
  patchUrl: '',
  briefs: { 'my-remix-1': { params: patch, hints: 0, name: 'Midnight “Wobble” 🎹', note: 'darker & slower', base: 'acid-303', phrase: 'bassRiff' } },
  learn: { done: 4, total: 9 },
  gradeRule: 2,
  help: { clues: { 'sd-2': 1 }, revealed: ['pm-pluck'] }
};

for (const old of oldCodes) {
  test(`an old code still opens: ${old.format}, ${old.name}`, async () => {
    const d = await decodeSubmission(old.code);
    assert.ok(d, 'the code can no longer be read');
    const s = d.submission;
    assert.equal(s.studentName, old.name);
    assert.deepEqual(Object.fromEntries(s.completedTasks.map((t) => [t.taskId, t.tries ? [t.score, t.tries] : t.score])), old.tasks);
    assert.deepEqual(Object.keys(s.briefs ?? {}), old.sounds);
    const g = gradesFor(s.completedTasks, s.assignedTasks, s.gradeRule ?? 1);
    assert.deepEqual(
      { ear: g.ear && [g.ear.done, g.ear.score], doctor: g.doctor && [g.doctor.done, g.doctor.score], patchMaster: g.patchMaster && [g.patchMaster.tried, g.patchMaster.score] },
      old.grades
    );
  });
}

test('everything a student did survives the trip through a code', async () => {
  const d = await decodeSubmission(await encodeSubmission(work, patch));
  assert.ok(d);
  assert.equal(d.submission.studentName, 'Zoë D');
  assert.equal(d.submission.assignmentCode, 'Unit 2');
  assert.deepEqual(d.submission.completedTasks.map((t) => [t.taskId, t.score, t.tries]), [['sd-1', 95, undefined], ['pm-flute', 62, 3], ['my-remix-1', 100, undefined]]);
  assert.deepEqual(d.submission.briefs, work.briefs);
  assert.deepEqual(d.submission.learn, { done: 4, total: 9 });
  assert.deepEqual(d.submission.help, work.help);
  assert.equal(d.submission.gradeRule, 2);
  assert.deepEqual(d.patchParams, patch);
});

test('every Playground preset survives a patch code', async () => {
  for (const p of INITIAL_PRESETS) assert.deepEqual(await decodePatch(await encodePatch(p.params)), p.params, p.name);
});

test('a code changed by hand is flagged for the teacher and refused everywhere else; a cut-off one is refused', async () => {
  const code = await encodeSubmission(work, patch);
  const edited = code.slice(0, -1) + (code.at(-1) === '0' ? '1' : '0');
  assert.equal(await decodeSubmission(edited), null);
  assert.equal((await decodeSubmissionForGrading(edited))?.edited, true);
  assert.equal(await decodeSubmissionForGrading(code.slice(0, 50)), null);
  assert.equal(await decodeSubmissionForGrading('hello'), null);
});

test('a whole pasted Classroom page: links and file names are ignored, and a broken code gets a name', async () => {
  const code = await encodeSubmission(work, patch);
  const page = [
    'Ana Q', 'Turned in', 'Dec 18, 9:41 AM', oldCodes[0].code, 'Screenshot_2026-12-18-09-41-22_Chrome.png', 'Add private comment…',
    'Ben R', 'Turned in late', code, 'https://docs.google.com/document/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789/edit?usp=sharing',
    'Cy T', 'Turned in', 'Dec 18, 9:50 AM', code.slice(0, 60),
    'Dee V', 'Turned in', `https://synthlab.example/?report=${encodeURIComponent(oldCodes[1].code)}`,
    'Eli W', 'Turned in', code
  ].join('\n');
  const r = await parseBatch(page);
  assert.deepEqual(r.entries.map((e) => e.submission.studentName), [oldCodes[0].name, 'Zoë D', oldCodes[1].name]);
  assert.deepEqual(r.unreadable, ['Cy T']);
  assert.equal(r.duplicatesRemoved, 1);
  assert.match(r.entries[1].flags.join(), /pasted 2 times \(next to Ben R and Eli W\)/);
});

test('both Patch Master submissions survive the trip, and decide the grade', async () => {
  const task = { taskId: 'pm-flute', taskTitle: 'x', score: 90, tries: 2, first: 50 };
  const d = await decodeSubmission(await encodeSubmission({ ...work, assignedTasks: undefined, completedTasks: [task] }, patch));
  const { taskTitle: _title, ...back } = d!.submission.completedTasks[0];
  assert.deepEqual(back, { taskId: 'pm-flute', score: 90, tries: 2, first: 50 });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TASKS, type DoneTask, cleanTaskList, gradesFor, patchLocked, patchTaskPoints, submitPatch } from '../src/utils/taskCatalog';

const ids = (cat: string) => ALL_TASKS.filter((t) => t.category === cat).map((t) => t.id);
const ear = ids('Blind Ear Test');
const doctor = ids('Synth Doctor');
const patches = ids('Patch Matcher');

test('nothing done: no score at all, not a 0 for the work that is left', () => {
  const g = gradesFor([]);
  assert.equal(g.ear?.score, null);
  assert.equal(g.doctor?.score, null);
  assert.equal(g.patchMaster?.score, null);
  assert.equal(g.ear?.done, 0);
});

test('unfinished work never lowers the grade: 3 of 10 tickets is 3/10 and 100%', () => {
  const g = gradesFor(doctor.slice(0, 3).map((taskId) => ({ taskId, score: 100 })));
  assert.deepEqual(g.doctor, { score: 100, done: 3, total: 10 });
});

test('Ear Training: 25% for answering, 75% more for hearing it right', () => {
  assert.equal(gradesFor([{ taskId: ear[0], score: 0 }]).ear?.score, 25);
  assert.equal(gradesFor([{ taskId: ear[0], score: 100 }]).ear?.score, 100);
  assert.equal(gradesFor([{ taskId: ear[0], score: 100 }, { taskId: ear[1], score: 0 }]).ear?.score, 63);
  assert.equal(gradesFor(ear.map((taskId, i) => ({ taskId, score: i < 6 ? 100 : 0 }))).ear?.score, 70, '6 of 10 right');
});

test('Patch Master: 50% for trying, and a match (80%) earns the rest', () => {
  assert.equal(gradesFor([{ taskId: patches[0], score: 0, tries: 1 }]).patchMaster?.score, 50);
  assert.equal(gradesFor([{ taskId: patches[0], score: 80, tries: 4 }]).patchMaster?.score, 100);
});

test('Patch Master: one check, then a final submission that counts changes at 75% and locks', () => {
  const at = (score: number): DoneTask => ({ taskId: patches[0], score });
  const check = submitPatch(undefined, at(0));
  assert.deepEqual([check.tries, check.first, patchLocked(check)], [1, undefined, false]);
  assert.equal(patchTaskPoints(check), 50);
  const final = submitPatch(check, at(80));
  assert.deepEqual([final.score, final.tries, final.first, patchLocked(final)], [80, 2, 0, true]);
  assert.equal(patchTaskPoints(final), 50 + 0.75 * 50);
  assert.equal(submitPatch(final, at(100)), final, 'locked for good');
  // Getting worse costs only 75% of what was lost, and a match at the check is already final.
  assert.equal(patchTaskPoints(submitPatch(submitPatch(undefined, at(79)), at(0))), patchTaskPoints({ ...at(79) }) - 0.75 * (patchTaskPoints({ ...at(79) }) - 50));
  assert.ok(patchLocked(submitPatch(undefined, at(80))));
  assert.equal(gradesFor([check]).patchMaster?.open, 1);
  assert.equal(gradesFor([final]).patchMaster?.open, 0);
});

test('codes from before the new Patch Master rule keep the points they had', () => {
  assert.equal(gradesFor([{ taskId: patches[0], score: 85, tries: 4 }], undefined, 1).patchMaster?.score, 100);
  assert.equal(gradesFor([{ taskId: patches[0], score: 68, tries: 4 }], undefined, 1).patchMaster?.score, 90);
});

test('Patch Master: patches not tried yet are left out', () => {
  assert.deepEqual(gradesFor([{ taskId: patches[0], score: 100, tries: 1 }]).patchMaster?.score, 100);
});

test('an assignment grades only what was picked', () => {
  const g = gradesFor([{ taskId: doctor[0], score: 90 }, { taskId: doctor[5], score: 10 }], [doctor[0], doctor[1]]);
  assert.deepEqual(g.doctor, { score: 90, done: 1, total: 2 });
  assert.equal(g.ear, null);
  assert.equal(g.patchMaster, null);
});

test('assignment links ignore anything that is not a real task', () => {
  assert.deepEqual(cleanTaskList([' sd-2', 'nope', 'sd-1', 'sd-2']), ['sd-1', 'sd-2']);
});

test('task ids never change: old codes and posted links use them', () => {
  assert.deepEqual(doctor, Array.from({ length: 10 }, (_, i) => `sd-${i + 1}`));
  assert.deepEqual(patches, ['pm-flute', 'pm-kick', 'pm-pluck', 'pm-clav', 'pm-pad', 'pm-dual-lead', 'pm-wind', 'pm-siren', 'pm-acid', 'pm-shimmer-pad']);
  assert.deepEqual(ids('My Presets'), ['my-adv-1', 'my-adv-2', 'my-remix-1', 'my-remix-2', 'my-original']);
  assert.deepEqual(ids('Sound Design'), ['br-wobble', 'br-pad', 'br-lead', 'br-pluck', 'br-ocean', 'br-door', 'br-robot', 'br-thunder']);
  assert.deepEqual(ear, EAR_IDS);
});
const EAR_IDS = ['ab-1','ab-2','ab-3','ab-4','ab-5','ab-6','ab-7','ab-8','ab-9','ab-10'];

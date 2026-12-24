import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TASKS, cleanTaskList, gradesFor } from '../src/utils/taskCatalog';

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

test('Ear Training: 50% for answering, 50% more for hearing it right', () => {
  assert.equal(gradesFor([{ taskId: ear[0], score: 0 }]).ear?.score, 50);
  assert.equal(gradesFor([{ taskId: ear[0], score: 100 }]).ear?.score, 100);
  assert.equal(gradesFor([{ taskId: ear[0], score: 100 }, { taskId: ear[1], score: 0 }]).ear?.score, 75);
});

test('Patch Master: 50% for trying, and a match (80%) earns the rest', () => {
  assert.equal(gradesFor([{ taskId: patches[0], score: 0, tries: 1 }]).patchMaster?.score, 50);
  assert.equal(gradesFor([{ taskId: patches[0], score: 80, tries: 4 }]).patchMaster?.score, 100);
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

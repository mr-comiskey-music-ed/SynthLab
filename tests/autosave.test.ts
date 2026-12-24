import test from 'node:test';
import assert from 'node:assert/strict';
import { hasWork, loadSaved, mergeTasks, writeSaved, type WorkSnapshot } from '../src/utils/autosave';
import { LEARN_STEPS } from '../src/utils/learnSteps';
import { ST_STEPS } from '../src/utils/soundtrap';
import { RS_STEPS } from '../src/utils/retroSynth';
import { DEFAULT_SYNTH_PARAMS } from '../src/utils/presets';

const KEY = 'synthlab:v1:autosave';
const blank = (): WorkSnapshot => ({
  tasks: [], briefs: {}, learnDone: LEARN_STEPS.map(() => 0), soundtrapDone: ST_STEPS.map(() => 0), retroDone: RS_STEPS.map(() => 0),
  help: { clues: {}, revealed: [] }
});

test('work comes back exactly as it was saved', () => {
  const snap: WorkSnapshot = {
    ...blank(),
    tasks: [{ taskId: 'sd-1', taskTitle: 'x', score: 95 }, { taskId: 'pm-kick', taskTitle: 'y', score: 71, tries: 4 }, { taskId: 'pm-clav', taskTitle: 'z', score: 60, tries: 2, first: 75 }, { taskId: 'pm-pad', taskTitle: 'w', score: 40, tries: 1, tips: ['cutoff', 'attack'] }],
    briefs: { 'my-original': { params: { ...DEFAULT_SYNTH_PARAMS, filterCutoff: 431, voiceMode: 'mono' }, hints: 0, name: 'Rain', note: 'soft', phrase: 'swell' } },
    learnDone: LEARN_STEPS.map((s, i) => (i < 2 ? s.missions.length : 0)),
    help: { clues: { 'sd-2': 2 }, revealed: ['pm-flute'] }
  };
  assert.equal(writeSaved(snap), true);
  assert.deepEqual(loadSaved()?.snapshot, snap);
});

test('an empty session is never offered back', () => {
  assert.equal(hasWork(blank()), false);
  writeSaved(blank());
  assert.equal(loadSaved(), null);
});

test('clues and revealed answers count as something to remember, so a reload cannot refund them', () => {
  assert.equal(hasWork({ ...blank(), help: { clues: { 'sd-1': 1 }, revealed: [] } }), true);
});

test('damaged or strange saves never crash the app', () => {
  for (const bad of ['', '{', '[]', 'null', '{"v":99,"data":{}}', '{"v":1,"data":{"tasks":"x","briefs":[1],"learnDone":{"a":1},"help":7}}']) {
    window.localStorage.setItem(KEY, bad);
    assert.equal(loadSaved(), null, bad);
  }
  window.localStorage.setItem(KEY, '{"v":1,"data":{"tasks":[{"taskId":"sd-1","score":"lots"},5,{"taskId":"sd-1","score":3}],"briefs":{"br-pad":{"params":{"filterCutoff":"loud","vco1Waveform":"kazoo"}}}}}');
  const s = loadSaved()!.snapshot;
  assert.equal(s.tasks.length, 1);
  assert.equal(s.briefs['br-pad'].params.filterCutoff, DEFAULT_SYNTH_PARAMS.filterCutoff);
  assert.equal(s.briefs['br-pad'].params.vco1Waveform, DEFAULT_SYNTH_PARAMS.vco1Waveform);
});

test('a browser that blocks saving is reported, not hidden', () => {
  const real = window.localStorage.setItem;
  window.localStorage.setItem = () => { throw new Error('blocked'); };
  assert.equal(writeSaved(blank()), false);
  window.localStorage.setItem = real;
});

test('the save has no place for a student name', () => {
  writeSaved({ ...blank(), tasks: [{ taskId: 'sd-1', taskTitle: 'x', score: 1 }], studentName: 'Zoë D' } as unknown as WorkSnapshot);
  assert.doesNotMatch(JSON.stringify(loadSaved()!.snapshot), /studentName|Zoë/);
});

test('a final Patch Master submission survives a merge, even when the earlier check scored higher', () => {
  const check = { taskId: 'pm-clav', taskTitle: 'z', score: 75, tries: 1 };
  const final = { taskId: 'pm-clav', taskTitle: 'z', score: 60, tries: 2, first: 75 };
  assert.deepEqual(mergeTasks([check], [final]), [final]);
  assert.deepEqual(mergeTasks([final], [check]), [final]);
  const better = { ...final, score: 90 };
  assert.deepEqual(mergeTasks([final], [better]), [better]);
});

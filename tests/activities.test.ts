import test from 'node:test';
import assert from 'node:assert/strict';
import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS } from '../src/utils/presets';
import { changedSince, nextPatchHint, scorePatch } from '../src/utils/patchScore';
import { checkDoctorFix } from '../src/utils/doctorCheck';
import { ADVENTURES } from '../src/utils/adventures';
import { LEARN_BASE, LEARN_STEPS } from '../src/utils/learnSteps';
import { SynthParams } from '../src/types';

const ticket = (n: number) => SYNTH_DOCTOR_TICKETS.find((t) => t.ticketNumber === n)!;
const fix = (n: number, change: Partial<SynthParams>) => checkDoctorFix(ticket(n), { ...ticket(n).brokenParams, ...change });

test('Synth Doctor: every ticket starts broken, and its own control fixes it', () => {
  for (const t of SYNTH_DOCTOR_TICKETS) {
    assert.equal(checkDoctorFix(t, t.brokenParams).fixed, false, t.title);
    const good = t.targetValues?.[0] ?? t.targetMin ?? t.targetMax;
    assert.equal(checkDoctorFix(t, { ...t.brokenParams, [t.paramKey]: good }).fixed, true, t.title);
  }
});

test('Synth Doctor: other fixes that sound right count, and say which control was meant', () => {
  assert.match(fix(103, { lfoDestination: 'cutoff' }).another!, /That works too/);
  assert.match(fix(108, { filterCutoff: 700, filterEnvAmount: 0 }).another!, /That works too/);
  assert.match(fix(109, { vco1Level: 0, vco2Level: 0.8, vco2Octave: -1 }).another!, /That works too/);
  assert.match(fix(110, { vco2Level: 0.8 }).another!, /That works too/);
});

test('Synth Doctor: silence is not a fix, and neither is half a fix', () => {
  for (const t of SYNTH_DOCTOR_TICKETS) {
    const good = t.targetValues?.[0] ?? t.targetMin ?? t.targetMax;
    assert.equal(checkDoctorFix(t, { ...t.brokenParams, [t.paramKey]: good, vco1Level: 0, vco2Level: 0, noiseLevel: 0 }).fixed, false, t.title);
  }
  assert.equal(fix(108, { filterCutoff: 700 }).fixed, false);
  assert.equal(fix(109, { vco2Level: 0.8, vco2Octave: -1 }).fixed, false);
});

test('Patch Master: starts well away, reaches 100, and an untouched patch is not a try', () => {
  for (const p of PATCH_MATCHER_CHALLENGES) {
    assert.ok(scorePatch(p.startParams, p).score <= 65, `${p.title} starts at ${scorePatch(p.startParams, p).score}%`);
    assert.equal(scorePatch(p.targetParams, p).score, 100, p.title);
    assert.equal(changedSince(p.startParams, p.startParams, p, 0.1), false, p.title);
    assert.ok(nextPatchHint(p.startParams, p, []), `${p.title} has a hint to give`);
    assert.equal(Object.values(p.gradeOn).reduce((a, b) => a + b, 0), 100, `${p.title} weights add up to 100`);
  }
});

test('adventures: no step is already done at the start', () => {
  for (const a of ADVENTURES)
    a.steps.forEach((s, i) => assert.equal(s.check({ ...LEARN_BASE, ...a.start }), false, `${a.name} step ${i + 1}`));
});

test('Learn: the first mission of every step needs a change', () => {
  LEARN_STEPS.forEach((s, i) => assert.equal(s.missions[0].check({ ...LEARN_BASE, ...s.start }), false, `step ${i + 1}: ${s.title}`));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { PATCH_MATCHER_CHALLENGES, SYNTH_DOCTOR_TICKETS } from '../src/utils/presets';
import { firstCheckTips, nextPatchHint, scorePatch } from '../src/utils/patchScore';
import { checkFix } from '../src/utils/doctorCheck';
import { significantChanges } from '../src/utils/significance';
import { PATCH_MIN_CHANGES, patchMasterPoints } from '../src/utils/taskCatalog';
import { ADVENTURES } from '../src/utils/adventures';
import { LEARN_BASE, LEARN_STEPS } from '../src/utils/learnSteps';
import { briefTips } from '../src/utils/briefs';
import { SynthParams } from '../src/types';

const ticket = (n: number) => SYNTH_DOCTOR_TICKETS.find((t) => t.ticketNumber === n)!;
const fix = (n: number, change: Partial<SynthParams>) => checkFix(ticket(n), { ...ticket(n).brokenParams, ...change });

test('Synth Doctor: every ticket starts broken, and its own control fixes it', () => {
  for (const t of SYNTH_DOCTOR_TICKETS) {
    assert.equal(checkFix(t, t.brokenParams), 'not-fixed', t.title);
    const good = t.targetValues?.[0] ?? t.targetMin ?? t.targetMax;
    assert.equal(checkFix(t, { ...t.brokenParams, [t.paramKey]: good }), 'fixed', t.title);
  }
});

test('Synth Doctor: other fixes that sound right count, and say which control was meant', () => {
  const other: [number, Partial<SynthParams>][] = [
    [103, { lfoDestination: 'cutoff' }],
    [108, { filterCutoff: 700, filterEnvAmount: 0 }],
    [109, { vco1Level: 0, vco2Level: 0.8, vco2Octave: -1 }],
    [110, { vco2Level: 0.7 }],
    [110, { vco1Waveform: 'sawtooth' }]
  ];
  for (const [n, change] of other) {
    assert.equal(fix(n, change), 'fixed-another-way', `#${n}`);
    assert.ok(ticket(n).altExplanation, `#${n} explains the other fix`);
  }
});

test('Synth Doctor: silence is not a fix, and neither is half a fix', () => {
  for (const t of SYNTH_DOCTOR_TICKETS) {
    const good = t.targetValues?.[0] ?? t.targetMin ?? t.targetMax;
    assert.doesNotMatch(checkFix(t, { ...t.brokenParams, [t.paramKey]: good, vco1Level: 0, vco2Level: 0, noiseLevel: 0 }), /^fixed/, t.title);
  }
  assert.equal(fix(108, { filterCutoff: 700 }), 'not-fixed');
  assert.equal(fix(110, { vco2Level: 0.7, vco2PulseWidth: 0.94 }), 'not-fixed', 'a second thin pulse has no body either');
  assert.equal(fix(109, { vco2Level: 0.8, vco2Octave: -1 }), 'not-fixed');
});

test('Patch Master: an untouched patch is not a try and earns nothing past the 50, and the target reaches 100', () => {
  for (const p of PATCH_MATCHER_CHALLENGES) {
    const start = scorePatch(p.startParams, p).score;
    assert.equal(patchMasterPoints(p.id, start), 50, p.title);
    assert.ok(start < 80, `${p.title} starts at ${start}%, already a match`);
    assert.equal(scorePatch(p.targetParams, p).score, 100, p.title);
    assert.ok(significantChanges(p.startParams, p.startParams).length < PATCH_MIN_CHANGES, p.title);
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

test('Patch Master: the first check names what to listen for, never a value or a direction', () => {
  for (const p of PATCH_MATCHER_CHALLENGES) {
    const tips = firstCheckTips(scorePatch(p.startParams, p).aspects);
    assert.ok(tips.length >= 1 && tips.length <= 3, p.title);
    for (const t of tips) assert.doesNotMatch(t.text, /\d ?(Hz|s|%)|turn (it )?(up|down)|raise|lower|too /i, t.text);
  }
  assert.equal(firstCheckTips(scorePatch(PATCH_MATCHER_CHALLENGES[0].targetParams, PATCH_MATCHER_CHALLENGES[0]).aspects).length, 0);
});

test('Swirling Wind: its own recipe gets no tips, and the starting sound does', () => {
  const wind = { ...LEARN_BASE, vco1Level: 0, vco2Level: 0, noiseLevel: 0.8, filterCutoff: 800, filterResonance: 7, lfoDestination: 'cutoff' as const, lfoRate: 0.3, lfoDepth: 0.5, ampAttack: 1, ampRelease: 2 };
  assert.deepEqual(briefTips('br-thunder', wind), []);
  assert.ok(briefTips('br-thunder', LEARN_BASE).length > 0);
});

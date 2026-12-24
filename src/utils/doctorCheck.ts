import { SynthDoctorTicket, SynthParams, WaveformType } from '../types';

/**
 * Judges a Synth Doctor fix. A fix counts when the client's problem is really gone, whichever control did
 * it, and the synth still makes a sound (muting everything also "stops the buzz").
 */
export type FixResult = 'fixed' | 'fixed-another-way' | 'silent' | 'not-fixed';

/** Levels as they reach the filter, with the oscillator balance applied (same math as the engine). */
export const oscLevels = (p: SynthParams) => ({
  vco1: p.vco1Level * (p.oscBalance <= 0 ? 1 : 1 - p.oscBalance),
  vco2: p.vco2Level * (p.oscBalance >= 0 ? 1 : 1 + p.oscBalance),
  noise: p.noiseLevel,
});
/** Quieter than this, a source doesn't count as heard. */
const HEARD = 0.1;
/** The Filter EG at full Amount opens the filter by this many Hz (as in the engine). */
const FILTER_ENV_HZ = 8000;

const pitched = (p: SynthParams) => {
  const l = oscLevels(p);
  return [
    { level: l.vco1, wave: p.vco1Waveform, duty: p.vco1PulseWidth, semis: p.vco1Octave * 12 + p.vco1Semi },
    { level: l.vco2, wave: p.vco2Waveform, duty: p.vco2PulseWidth, semis: p.vco2Octave * 12 + p.vco2Semi },
  ].filter((o) => o.level >= HEARD);
};

/** Whether a held note can be heard at all. */
export function makesSound(p: SynthParams): boolean {
  const l = oscLevels(p);
  if (Math.max(l.vco1, l.vco2, l.noise) < HEARD || p.masterVolume < 0.05) return false;
  // A filter shut below the note, with no envelope to open it, lets nothing through.
  if (p.filterCutoff + Math.max(0, p.filterEnvAmount / 100) * FILTER_ENV_HZ < 80) return false;
  // Sustain at 0 with a blink of a Decay is only a click.
  return p.ampSustain >= 0.05 || p.ampDecay >= 0.05;
}

/** Cutoff while a note is held: the knob plus what the Filter EG adds at its Sustain level. */
export const heldCutoff = (p: SynthParams) => p.filterCutoff + (p.filterEnvAmount / 100) * FILTER_ENV_HZ * p.modSustain;

const SMOOTH: WaveformType[] = ['sine', 'triangle'];
/** No buzz: every oscillator that's heard is a smooth wave, or the filter keeps the buzz out (for the ticket's high notes). */
export function isSmooth(p: SynthParams): boolean {
  if (pitched(p).every((o) => SMOOTH.includes(o.wave))) return true;
  const trackUp = Math.pow(784 / 261.63, p.filterKeyTracking);
  return p.filterCutoff * trackUp + Math.max(0, p.filterEnvAmount / 100) * FILTER_ENV_HZ <= 1300 && p.filterResonance < 6;
}

/** In a bass register: something sounds an octave or more down, and nothing is still an octave up. */
export function isLow(p: SynthParams): boolean {
  const oscs = pitched(p);
  return oscs.some((o) => o.semis <= -12) && !oscs.some((o) => o.semis >= 12);
}

/** Has body: something with a full wave is clearly heard, at the written pitch or lower (not just a thin pulse). */
export const isFull = (p: SynthParams): boolean =>
  pitched(p).some((o) => o.level >= 0.4 && o.semis < 12 && (o.wave !== 'square' || (o.duty >= 0.35 && o.duty <= 0.65)));

function expectedFix(t: SynthDoctorTicket, p: SynthParams): boolean {
  const v = p[t.paramKey];
  if (t.targetValues) return t.targetValues.includes(v);
  if (typeof v === 'number' && (t.targetMin !== undefined || t.targetMax !== undefined))
    return (t.targetMin === undefined || v >= t.targetMin) && (t.targetMax === undefined || v <= t.targetMax);
  return t.targetValue !== undefined && v === t.targetValue;
}

export function checkFix(t: SynthDoctorTicket, p: SynthParams): FixResult {
  const expected = expectedFix(t, p);
  const gone = t.isFixed ? t.isFixed(p) : expected;
  if (!gone) return 'not-fixed';
  if (!makesSound(p)) return 'silent';
  return expected ? 'fixed' : 'fixed-another-way';
}

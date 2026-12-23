import { SynthDoctorTicket, SynthParams } from '../types';

/**
 * Did the student fix a Synth Doctor ticket? The control each ticket is about always counts, and so does
 * any other fix that really solves the client's problem by ear (Miles' call, Dec 2026). Those get a
 * sentence naming the control the ticket was about, so the lesson still lands.
 */
export interface DoctorResult {
  fixed: boolean;
  /** Fixed another way: what they did, and which control the ticket was about. */
  another?: string;
  /** Not fixed, but worth a specific nudge. */
  note?: string;
}

const NO: DoctorResult = { fixed: false };
const smooth = (w: string) => w === 'sine' || w === 'triangle';

/** The control the ticket is about, set where it should be. */
export function intendedFix(t: SynthDoctorTicket, p: SynthParams): boolean {
  const v = p[t.paramKey];
  if (t.targetValues) return t.targetValues.includes(v);
  if (typeof v === 'number' && (t.targetMin !== undefined || t.targetMax !== undefined))
    return (t.targetMin === undefined || v >= t.targetMin) && (t.targetMax === undefined || v <= t.targetMax);
  return t.targetValue !== undefined && v === t.targetValue;
}

/** Same as the engine: EG Amount 100% opens the filter this far. */
const FILTER_ENV_HZ = 8000;
const NOTE_C4 = 261.63;

/**
 * How much buzz (harmonics above the note itself) gets through the filter, next to the note, for a saw
 * around the top of the flute phrase. A bare triangle wave scores about 0.12; a bare saw about 0.8.
 */
export function buzzLeft(p: SynthParams, withEg: boolean): number {
  const note = 880;
  // A long enough Filter EG Decay keeps the filter open for most of a note; a very short one is just a click.
  const eg = p.modDecay > 0.06 ? 1 : p.modSustain;
  const cutoff = p.filterCutoff * Math.pow(note / NOTE_C4, p.filterKeyTracking) + (withEg ? (p.filterEnvAmount / 100) * FILTER_ENV_HZ * eg : 0);
  const order = p.filterRolloff === -24 ? 4 : 2;
  const pass = (f: number) => 1 / Math.sqrt(1 + Math.pow(f / cutoff, 2 * order));
  const own = pass(note);
  if (own < 0.2) return Infinity; // the note itself is gone too
  let sum = 0;
  for (let n = 2; n <= 16; n++) sum += (pass(n * note) / n / own) ** 2;
  return Math.sqrt(sum);
}
const BUZZ_OK = 0.3;

export function checkDoctorFix(t: SynthDoctorTicket, p: SynthParams): DoctorResult {
  if (Math.max(p.vco1Level, p.vco2Level, p.noiseLevel) < 0.05)
    return { fixed: false, note: 'Nothing is making sound right now: every oscillator is turned down. Bring a level back up.' };
  if (intendedFix(t, p)) return { fixed: true };

  switch (t.id) {
    case 'sd-2': {
      // Filter EG holds the filter open for the whole note.
      const held = p.filterCutoff + (p.filterEnvAmount / 100) * FILTER_ENV_HZ * p.modSustain;
      if (held >= (t.targetMin ?? Infinity))
        return { fixed: true, another: 'That works too! The Filter EG now holds the filter open on every note. The simpler fix is the Cutoff knob itself, which was set very low.' };
      return NO;
    }
    case 'sd-3':
      if (p.lfoDestination !== 'pitch')
        return { fixed: true, another: 'That works too! The LFO isn’t moving the pitch anymore, so the melody stays in tune. The other way is to turn LFO Depth down.' };
      return NO;
    case 'sd-5':
      if (p.filterCutoff >= 15000)
        return { fixed: true, another: 'That works too! With the Cutoff this high, the squealing peak is above the notes. The source of the squeal is the Resonance knob, so turning that down fixes it at any Cutoff.' };
      return NO;
    case 'sd-8': {
      if (p.vco1Level <= 0.05 && p.vco2Level >= 0.3 && smooth(p.vco2Waveform))
        return { fixed: true, another: 'That works too! You swapped in VCO 2 with a smooth wave. The quicker fix is changing VCO 1’s Waveform to Sine or Triangle.' };
      const onlySaw = p.vco2Level < 0.05 && p.noiseLevel < 0.05 && p.filterResonance <= 5;
      if (onlySaw && buzzLeft(p, true) <= BUZZ_OK)
        return { fixed: true, another: 'That works too! You filtered out the buzzy harmonics. The buzz starts at the source, though: changing VCO 1’s Waveform to Sine or Triangle means there is almost nothing to filter.' };
      if (onlySaw && buzzLeft(p, false) <= BUZZ_OK)
        return { fixed: false, note: 'Close! The low Cutoff takes the buzz out, but the Filter EG opens the filter back up on every note. Turn EG Amount down, or find where the buzz starts.' };
      return NO;
    }
    case 'sd-9':
      if (p.vco1Level <= 0.05 && p.vco2Level >= 0.4 && p.vco2Octave <= -1)
        return { fixed: true, another: 'That works too! You put a low VCO 2 in place of the high VCO 1. The quicker fix is VCO 1’s Octave switch.' };
      return NO;
    case 'sd-10':
      if (p.vco2Waveform === 'square' && p.vco2Level >= 0.5)
        return { fixed: true, another: 'That works too! VCO 2’s full square wave brings the body back. The problem itself was VCO 1’s Pulse Width, squeezed far from 50%.' };
      return NO;
    default:
      return NO;
  }
}

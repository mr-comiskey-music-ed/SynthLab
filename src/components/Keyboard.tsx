import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { SubtractiveEngine } from '../audio/synthEngine';
import { ThemeMode, SynthParams } from '../types';
import { FRAME_MS } from './vizUtils';

interface KeyboardProps {
  engine: SubtractiveEngine;
  theme: ThemeMode;
  params?: SynthParams;
  octaveOffset?: number;
  onOctaveChange?: (oct: number) => void;
}

interface KeyDef {
  note: string;
  isBlack: boolean;
  pcKey?: string;
  label: string;
}

interface NoteEnvelopeState {
  pressTime: number;
  releaseTime: number | null;
  releaseLevel: number;
  currentLevel: number;
}

interface PianoKeyProps extends KeyDef {
  isActive: boolean;
  /** 0-1, how far up its volume envelope this note is. */
  envLevel: number;
  /** Black keys: where the key sits, in percent. */
  left: number;
  isMouseDownRef: React.MutableRefObject<boolean>;
  onPress: (note: string) => void;
  onRelease: (note: string) => void;
}

/** One key. Memoized, so while a note moves through its envelope only that key redraws. */
const PianoKey = React.memo<PianoKeyProps>(
  ({ note, isBlack, pcKey, label, isActive, envLevel, left, isMouseDownRef, onPress, onRelease }) => {
    const isTop15 = envLevel >= 0.85;
    const redMix = Math.max(0, Math.min(1, (envLevel - 0.85) / 0.15));

    if (!isBlack) {
      return (
        <div
          data-note={note}
          onMouseDown={() => {
            isMouseDownRef.current = true;
            onPress(note);
          }}
          onMouseUp={() => onRelease(note)}
          onMouseEnter={() => {
            if (isMouseDownRef.current) onPress(note);
          }}
          onMouseLeave={() => {
            if (isMouseDownRef.current) onRelease(note);
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            onPress(note);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            onRelease(note);
          }}
          className={`relative flex-1 flex flex-col justify-end items-center pb-2 cursor-pointer rounded-b transition-all border-r border-slate-400/40 select-none overflow-hidden ${
            isActive
              ? isTop15
                ? 'bg-red-200 text-black'
                : 'bg-amber-100 text-black'
              : 'bg-gradient-to-b from-[#f8fafc] via-[#f1f5f9] to-[#e2e8f0] text-slate-800 hover:bg-[#e2e8f0]'
          }`}
        >
          {/* Real-time Amp Envelope Highlight Overlay with Red Fade at top 15% */}
          <div
            className="absolute inset-0 pointer-events-none rounded-b"
            style={{
              opacity: envLevel > 0.005 ? 1 : 0,
              background:
                redMix > 0
                  ? `linear-gradient(to top, rgba(239, 68, 68, ${0.85 + redMix * 0.15}), rgba(248, 113, 113, ${0.72 + redMix * 0.2}) 45%, rgba(254, 202, 202, ${0.5 + redMix * 0.3}) 100%)`
                  : `linear-gradient(to top, rgba(245, 158, 11, ${envLevel * 0.95}), rgba(251, 191, 36, ${envLevel * 0.8}) 50%, rgba(254, 243, 199, ${envLevel * 0.55}) 100%)`,
              boxShadow:
                envLevel > 0.05
                  ? redMix > 0
                    ? `inset 0 -${Math.round(envLevel * 75)}px 24px rgba(239, 68, 68, ${0.7 + redMix * 0.3}), 0 0 ${Math.round(redMix * 18)}px rgba(239, 68, 68, 0.75)`
                    : `inset 0 -${Math.round(envLevel * 55)}px 20px rgba(245, 158, 11, ${envLevel * 0.9})`
                  : 'none',
            }}
          />

          {/* Live Key Tip Level Indicator - Red at top 15%, Amber otherwise */}
          {envLevel > 0.01 && (
            <div
              className="absolute bottom-0 left-0 right-0 h-2 rounded-b pointer-events-none"
              style={{
                opacity: Math.min(1, envLevel * 1.2),
                backgroundColor: redMix > 0 ? '#ef4444' : '#f59e0b',
                boxShadow: redMix > 0 ? '0 0 14px #ef4444' : '0 0 8px #f59e0b',
              }}
            />
          )}

          {pcKey && (
            <span
              className={`relative z-10 text-[11px] font-mono font-bold px-1 py-0.5 rounded mb-1 transition-colors ${
                redMix > 0
                  ? 'bg-red-950/60 text-white font-extrabold'
                  : envLevel > 0.4
                  ? 'bg-black/20 text-black'
                  : 'bg-black/10 text-slate-700'
              }`}
            >
              {pcKey}
            </span>
          )}
          <span
            className={`relative z-10 text-[11px] font-mono font-semibold transition-colors ${
              redMix > 0
                ? 'text-red-950 font-extrabold'
                : envLevel > 0.4
                ? 'text-black font-bold'
                : 'text-slate-600'
            }`}
          >
            {label}
          </span>
        </div>
      );
    } else {
      // Black Key
      return (
        <div
          data-note={note}
          onMouseDown={(e) => {
            e.stopPropagation();
            isMouseDownRef.current = true;
            onPress(note);
          }}
          onMouseUp={(e) => {
            e.stopPropagation();
            onRelease(note);
          }}
          onMouseEnter={() => {
            if (isMouseDownRef.current) onPress(note);
          }}
          onMouseLeave={() => {
            if (isMouseDownRef.current) onRelease(note);
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPress(note);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRelease(note);
          }}
          className={`absolute z-20 h-24 sm:h-28 w-5 sm:w-7 -ml-2.5 sm:-ml-3.5 rounded-b flex flex-col justify-end items-center pb-1 cursor-pointer transition-all shadow-lg border border-black/80 select-none overflow-hidden ${
            isActive
              ? isTop15
                ? 'bg-red-600 text-white shadow-[0_0_16px_#ef4444]'
                : 'bg-amber-500 text-black shadow-[0_0_14px_#fbbf24]'
              : 'bg-gradient-to-b from-[#2b3038] via-[#1a1d22] to-[#0c0e11] text-amber-200 hover:brightness-125'
          }`}
          style={{
            // Position over boundary of adjacent white keys
            left: `${left}%`,
          }}
        >
          {/* Real-time Amp Envelope Highlight Overlay for Black Keys */}
          <div
            className="absolute inset-0 pointer-events-none rounded-b"
            style={{
              opacity: envLevel > 0.005 ? 1 : 0,
              background:
                redMix > 0
                  ? `linear-gradient(to top, rgba(239, 68, 68, ${0.92 + redMix * 0.08}), rgba(220, 38, 38, ${0.85 + redMix * 0.15}))`
                  : `linear-gradient(to top, rgba(245, 158, 11, ${envLevel * 0.95}), rgba(217, 119, 6, ${envLevel * 0.85}))`,
              boxShadow:
                envLevel > 0.05
                  ? redMix > 0
                    ? `0 0 ${Math.round(20 + redMix * 16)}px rgba(239, 68, 68, ${0.85 + redMix * 0.15})`
                    : `0 0 ${Math.round(envLevel * 20)}px rgba(245, 158, 11, ${envLevel})`
                  : 'none',
            }}
          />

          {pcKey && (
            <span
              className={`relative z-10 text-[11px] font-mono font-bold mb-0.5 transition-colors ${
                redMix > 0
                  ? 'text-white font-extrabold'
                  : envLevel > 0.4
                  ? 'text-black font-extrabold'
                  : 'text-amber-300/90'
              }`}
            >
              {pcKey}
            </span>
          )}
        </div>
      );
    }
  },
);

export const Keyboard: React.FC<KeyboardProps> = ({
  engine,
  theme,
  params,
  octaveOffset = 3,
  onOctaveChange,
}) => {
  const [octave, setOctave] = useState<number>(octaveOffset);
  const [activeNotes, setActiveNotes] = useState<Set<string>>(new Set());
  const [midiStatus, setMidiStatus] = useState<string>('Detecting MIDI...');
  const [keyLevels, setKeyLevels] = useState<Record<string, number>>({});
  const isMouseDownRef = useRef(false);

  // Map to track the ADSR envelope state per note in real-time
  const envelopeMapRef = useRef<Map<string, NoteEnvelopeState>>(new Map());
  const animFrameIdRef = useRef<number | null>(null);

  // Initialize MIDI on mount
  useEffect(() => {
    engine.setupMidi((status) => setMidiStatus(status));
  }, [engine]);

  // Sync active notes with the engine
  useEffect(() => {
    engine.onActiveNotesChange = (notes) => {
      setActiveNotes(new Set(notes));
    };
  }, [engine]);

  // Track key press/release transitions to drive envelope animations
  useEffect(() => {
    const now = performance.now();
    const envMap = envelopeMapRef.current;

    // Detect newly pressed notes
    activeNotes.forEach((note) => {
      if (!envMap.has(note) || envMap.get(note)!.releaseTime !== null) {
        const existing = envMap.get(note);
        envMap.set(note, {
          pressTime: now,
          releaseTime: null,
          releaseLevel: existing ? existing.currentLevel : 0,
          currentLevel: existing ? existing.currentLevel : 0,
        });
      }
    });

    // Detect newly released notes
    envMap.forEach((state, note) => {
      if (!activeNotes.has(note) && state.releaseTime === null) {
        state.releaseTime = now;
        state.releaseLevel = state.currentLevel;
      }
    });
  }, [activeNotes]);

  // Real-time animation loop computing the Amp Envelope amplitude curve for all active keys
  useEffect(() => {
    let isCancelled = false;
    let lastFrame = 0;

    const tick = () => {
      if (isCancelled) return;
      const now = performance.now();
      if (now - lastFrame < FRAME_MS) {
        animFrameIdRef.current = requestAnimationFrame(tick);
        return;
      }
      lastFrame = now;
      const envMap = envelopeMapRef.current;

      const attack = Math.max(0.005, params?.ampAttack ?? 0.01);
      const decay = Math.max(0.01, params?.ampDecay ?? 0.3);
      const sustain = Math.max(0, Math.min(1, params?.ampSustain ?? 0.7));
      const release = Math.max(0.01, params?.ampRelease ?? 0.2);

      const nextLevels: Record<string, number> = {};
      let hasRunningNotes = false;

      envMap.forEach((state, note) => {
        if (state.releaseTime === null) {
          // Key is held down: Attack -> Decay -> Sustain
          const elapsedSec = (now - state.pressTime) / 1000;
          if (elapsedSec < attack) {
            // Attack stage: rising smoothly to 1.0
            state.currentLevel = Math.min(1.0, elapsedSec / attack);
          } else if (elapsedSec < attack + decay) {
            // Decay stage: falling from 1.0 to sustain
            const p = (elapsedSec - attack) / decay;
            state.currentLevel = Math.max(sustain, 1.0 - (1.0 - sustain) * p);
          } else {
            // Sustain stage: holding steady
            state.currentLevel = sustain;
          }
          nextLevels[note] = state.currentLevel;
          hasRunningNotes = true;
        } else {
          // Key was released: falling from releaseLevel to 0
          const relElapsedSec = (now - state.releaseTime) / 1000;
          if (relElapsedSec < release) {
            const p = relElapsedSec / release;
            state.currentLevel = Math.max(0, state.releaseLevel * (1.0 - p));
            nextLevels[note] = state.currentLevel;
            hasRunningNotes = true;
          } else {
            state.currentLevel = 0;
            envMap.delete(note);
          }
        }
      });

      // Rounded to steps too small to see, and skipped when nothing moved (a held note at its sustain
      // level), so the keys are only redrawn when they change.
      for (const n in nextLevels) nextLevels[n] = Math.round(nextLevels[n] * 50) / 50;
      setKeyLevels((prev) => {
        const names = Object.keys(nextLevels);
        return names.length === Object.keys(prev).length && names.every((n) => prev[n] === nextLevels[n]) ? prev : nextLevels;
      });

      // Continue loop if keys are active or held
      if (hasRunningNotes || activeNotes.size > 0) {
        animFrameIdRef.current = requestAnimationFrame(tick);
      } else {
        animFrameIdRef.current = null;
      }
    };

    if (activeNotes.size > 0 || envelopeMapRef.current.size > 0) {
      if (!animFrameIdRef.current) {
        animFrameIdRef.current = requestAnimationFrame(tick);
      }
    }

    return () => {
      isCancelled = true;
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
    };
  }, [activeNotes, params?.ampAttack, params?.ampDecay, params?.ampSustain, params?.ampRelease]);

  const handleOctaveShift = useCallback(
    (delta: number) => {
      const newOct = Math.max(1, Math.min(6, octave + delta));
      setOctave(newOct);
      if (onOctaveChange) onOctaveChange(newOct);
    },
    [octave, onOctaveChange]
  );

  // Key map for computer keyboard
  // Row 1: A W S E D F T G Y H U J K O L P
  const keyToNoteMap = useCallback(
    (key: string): string | null => {
      const mapping: Record<string, { note: string; octShift: number }> = {
        a: { note: 'C', octShift: 0 },
        w: { note: 'C#', octShift: 0 },
        s: { note: 'D', octShift: 0 },
        e: { note: 'D#', octShift: 0 },
        d: { note: 'E', octShift: 0 },
        f: { note: 'F', octShift: 0 },
        t: { note: 'F#', octShift: 0 },
        g: { note: 'G', octShift: 0 },
        y: { note: 'G#', octShift: 0 },
        h: { note: 'A', octShift: 0 },
        u: { note: 'A#', octShift: 0 },
        j: { note: 'B', octShift: 0 },
        k: { note: 'C', octShift: 1 },
        o: { note: 'C#', octShift: 1 },
        l: { note: 'D', octShift: 1 },
        p: { note: 'D#', octShift: 1 },
        ';': { note: 'E', octShift: 1 },
      };

      const match = mapping[key.toLowerCase()];
      if (match) {
        return `${match.note}${octave + match.octShift}`;
      }
      return null;
    },
    [octave]
  );

  // Which note each held computer key started. Letting go stops that same note, even if the octave has
  // changed since.
  const heldKeysRef = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    // Letting go of a key while another window has the focus is never reported, so stop everything then.
    const releaseAll = () => {
      isMouseDownRef.current = false;
      const notes = new Set(heldKeysRef.current.values());
      heldKeysRef.current.clear();
      notes.forEach((n) => engine.noteOff(n));
    };
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      releaseAll();
    };
  }, [engine]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if typing in an input, or for shortcuts like Ctrl+S
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key.toLowerCase() === 'z') {
        handleOctaveShift(-1);
        return;
      }
      if (e.key.toLowerCase() === 'x') {
        handleOctaveShift(1);
        return;
      }

      if (e.repeat) return;
      const note = keyToNoteMap(e.key);
      if (note && !heldKeysRef.current.has(e.code)) {
        heldKeysRef.current.set(e.code, note);
        if (!activeNotes.has(note)) engine.noteOn(note);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const note = heldKeysRef.current.get(e.code);
      if (!note) return;
      heldKeysRef.current.delete(e.code);
      if (![...heldKeysRef.current.values()].includes(note)) engine.noteOff(note);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [engine, keyToNoteMap, handleOctaveShift, activeNotes]);

  // Generate 2 octaves of keys starting at current octave
  const generateKeys = (): KeyDef[] => {
    const baseOct = octave;
    const structure: { n: string; isBlack: boolean; key?: string }[] = [
      { n: 'C', isBlack: false, key: 'A' },
      { n: 'C#', isBlack: true, key: 'W' },
      { n: 'D', isBlack: false, key: 'S' },
      { n: 'D#', isBlack: true, key: 'E' },
      { n: 'E', isBlack: false, key: 'D' },
      { n: 'F', isBlack: false, key: 'F' },
      { n: 'F#', isBlack: true, key: 'T' },
      { n: 'G', isBlack: false, key: 'G' },
      { n: 'G#', isBlack: true, key: 'Y' },
      { n: 'A', isBlack: false, key: 'H' },
      { n: 'A#', isBlack: true, key: 'U' },
      { n: 'B', isBlack: false, key: 'J' },

      { n: 'C', isBlack: false, key: 'K' },
      { n: 'C#', isBlack: true, key: 'O' },
      { n: 'D', isBlack: false, key: 'L' },
      { n: 'D#', isBlack: true, key: 'P' },
      { n: 'E', isBlack: false, key: ';' },
      { n: 'F', isBlack: false },
      { n: 'F#', isBlack: true },
      { n: 'G', isBlack: false },
      { n: 'G#', isBlack: true },
      { n: 'A', isBlack: false },
      { n: 'A#', isBlack: true },
      { n: 'B', isBlack: false },
      { n: 'C', isBlack: false },
    ];

    return structure.map((item, idx) => {
      const oct = idx < 12 ? baseOct : idx < 24 ? baseOct + 1 : baseOct + 2;
      const fullNote = `${item.n}${oct}`;
      return {
        note: fullNote,
        isBlack: item.isBlack,
        pcKey: item.key,
        label: `${item.n}${oct}`,
      };
    });
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const keys = useMemo(generateKeys, [octave]);
  const whiteCount = keys.filter((k) => !k.isBlack).length;

  const handleKeyTrigger = useCallback((note: string) => engine.noteOn(note), [engine]);

  const handleKeyRelease = useCallback((note: string) => engine.noteOff(note), [engine]);

  return (
    <div
      id="synth-keyboard-dock"
      className={`relative p-3 rounded-xl border select-none transition-all shadow-xl ${
        theme === 'hardware-bench'
          ? 'bg-[#181d22] border-[#2d3640]'
          : 'bg-[#121418] border-[#222730]'
      }`}
      onMouseUp={() => {
        isMouseDownRef.current = false;
      }}
      onMouseLeave={() => {
        isMouseDownRef.current = false;
        engine.allNotesOff();
      }}
    >
      {/* Keyboard Header / Controls */}
      <div className="flex items-center justify-between mb-2 px-1 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-semibold tracking-[0.02em] text-slate-300">
            KEYBOARD CONTROLLER
          </span>

          {/* Octave Controls */}
          <div className="flex items-center gap-1 bg-black/40 px-2 py-0.5 rounded border border-white/10 font-mono text-xs">
            <span className="text-slate-400 text-[11px] uppercase mr-1">Octave:</span>
            <button
              type="button"
              onClick={() => handleOctaveShift(-1)}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold"
              title="Key: Z"
            >
              -
            </button>
            <span className="w-5 text-center font-bold text-amber-400">{octave}</span>
            <button
              type="button"
              onClick={() => handleOctaveShift(1)}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold"
              title="Key: X"
            >
              +
            </button>
            <span className="text-[11px] text-slate-500 ml-1">(Z / X)</span>
          </div>

          <span className="hidden sm:inline-block text-[11px] text-slate-400 font-mono">
            Type with: <kbd className="px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300">A-W-S-E-D-F...</kbd>
          </span>
        </div>
      </div>

      {/* Main Piano Roll Container */}
      <div className="relative flex items-stretch h-36 sm:h-44 w-full bg-black/60 rounded-lg p-1 border border-black/80 overflow-hidden shadow-inner">
        {/* White and Black Keys rendered in order */}
        {keys.map((k, i) => (
          <PianoKey
            key={k.note}
            note={k.note}
            isBlack={k.isBlack}
            pcKey={k.pcKey}
            label={k.label}
            isActive={activeNotes.has(k.note)}
            envLevel={keyLevels[k.note] ?? (activeNotes.has(k.note) ? 1 : 0)}
            left={k.isBlack ? (keys.slice(0, i).filter((x) => !x.isBlack).length / whiteCount) * 100 : 0}
            isMouseDownRef={isMouseDownRef}
            onPress={handleKeyTrigger}
            onRelease={handleKeyRelease}
          />
        ))}
      </div>
    </div>
  );
};

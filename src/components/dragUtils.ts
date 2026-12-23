import type React from 'react';

/** Mouse or touch drag. Touch that starts here never scrolls the page. */
export function startDrag(
  e: React.MouseEvent | React.TouchEvent,
  onMove: (x: number, y: number, x0: number, y0: number) => void,
  onEnd?: () => void
) {
  const touch = 'touches' in e;
  if (touch && e.touches.length !== 1) return;
  if (!touch) e.preventDefault();
  const p0 = touch ? e.touches[0] : e;
  const x0 = p0.clientX;
  const y0 = p0.clientY;
  if (touch) {
    const move = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      if (ev.cancelable) ev.preventDefault();
      onMove(ev.touches[0].clientX, ev.touches[0].clientY, x0, y0);
    };
    const end = () => {
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
      onEnd?.();
    };
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
  } else {
    const move = (ev: MouseEvent) => onMove(ev.clientX, ev.clientY, x0, y0);
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      onEnd?.();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }
}

/**
 * Keyboard for knobs and sliders (role="slider"): which way and how far a key moves the control,
 * as a share of its travel. Arrows move 2% (Shift: fine, 0.5%), Page Up/Down 10%, Home/End jump to the ends.
 * Returns null for keys a slider doesn't use.
 */
export function keyNudge(e: React.KeyboardEvent): number | 'min' | 'max' | null {
  const fine = e.shiftKey ? 0.25 : 1;
  switch (e.key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return 0.02 * fine;
    case 'ArrowDown':
    case 'ArrowLeft':
      return -0.02 * fine;
    case 'PageUp':
      return 0.1;
    case 'PageDown':
      return -0.1;
    case 'Home':
      return 'min';
    case 'End':
      return 'max';
    default:
      return null;
  }
}

/**
 * Applies a keyNudge to a control whose travel runs 0..1. `toValue` turns a travel position into the
 * control's (rounded) value. If one nudge is too small to change a stepped value (Octave, a sync
 * division), it keeps going until the value moves, so every key press does something.
 */
export function nudgedValue(pos: number, d: number | 'min' | 'max', toValue: (pos: number) => number, current: number): number {
  if (d === 'min') return toValue(0);
  if (d === 'max') return toValue(1);
  for (let k = 1; k <= 100; k++) {
    const p = Math.max(0, Math.min(1, pos + d * k));
    const v = toValue(p);
    if (v !== current || p === 0 || p === 1) return v;
  }
  return current;
}

/** onKeyDown for a slider: runs `apply` with the new value and stops the page from scrolling. */
export function sliderKeys(pos: number, toValue: (pos: number) => number, current: number, apply: (v: number) => void) {
  return (e: React.KeyboardEvent) => {
    const d = keyNudge(e);
    if (d === null) return;
    e.preventDefault();
    const v = nudgedValue(pos, d, toValue, current);
    if (v !== current) apply(v);
  };
}

import { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Bottom of whatever is pinned to the top: the header, plus the assignment bar when there is one. Both are
 * sticky only on wider screens; on phones they scroll away, so never go above 0.
 */
export const measureHeader = () =>
  Math.max(0, ...[...document.querySelectorAll('header, [data-testid="assignment-bar"]')].map((el) => Math.round(el.getBoundingClientRect().bottom)));

const FLIGHT_MS = 520;
/** Scroll this much further back before the strip returns to the box, so it can't flicker at the edge. */
const RETURN_SLACK = 12;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * The "Try it" box pops out into a slim strip pinned under the header. It happens when the header reaches
 * the top edge of the box, so the student sees it leave the box, and it goes back the same way.
 * `shellRef` is an empty outline that flies between the two; the page itself never changes height.
 */
export function useMissionStrip(
  boxRef: RefObject<HTMLElement | null>,
  stripRef: RefObject<HTMLElement | null>,
  shellRef: RefObject<HTMLElement | null>,
  deps: unknown[]
) {
  const [shown, setShown] = useState(false);
  const [headerBottom, setHeaderBottom] = useState(0);

  useEffect(() => {
    const update = () => {
      const box = boxRef.current;
      if (!box) return;
      const hb = measureHeader();
      setHeaderBottom(hb);
      const top = box.getBoundingClientRect().top;
      setShown((was) => top < hb + (was ? RETURN_SLACK : 0));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const wasShown = useRef(shown);
  /** Where the outline is: 0 = on the box, 1 = on the strip. */
  const progress = useRef(0);
  const frame = useRef(0);
  useLayoutEffect(() => {
    if (wasShown.current === shown) return;
    wasShown.current = shown;
    cancelAnimationFrame(frame.current);
    const goal = shown ? 1 : 0;
    const settle = () => {
      progress.current = goal;
      shellRef.current?.style.removeProperty('opacity');
      stripRef.current?.style.removeProperty('opacity');
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return settle();

    // Both ends are measured on every frame: the page is usually still scrolling, so the box is moving.
    // Turning around mid-flight just heads the other way from the current spot.
    let last = performance.now();
    const draw = () => {
      const box = boxRef.current;
      const strip = stripRef.current;
      const shell = shellRef.current;
      if (!box || !strip || !shell) return settle();
      const t = progress.current;
      const e = easeInOut(t);
      const a = box.getBoundingClientRect();
      const b = strip.getBoundingClientRect();
      const mix = (from: number, to: number) => `${from + (to - from) * e}px`;
      shell.style.left = mix(a.left, b.left);
      shell.style.top = mix(a.top, b.top);
      shell.style.width = mix(a.width, b.width);
      shell.style.height = mix(a.height, b.height);
      // The outline fades at both ends; the strip's own text appears over the second half.
      shell.style.opacity = String(Math.min(clamp01(t / 0.15), clamp01((1 - t) / 0.2)));
      strip.style.opacity = String(clamp01((t - 0.45) / 0.4));
    };
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / FLIGHT_MS;
      last = now;
      progress.current = clamp01(progress.current + (shown ? dt : -dt));
      if (progress.current === goal) return settle();
      draw();
      frame.current = requestAnimationFrame(tick);
    };
    draw();
    frame.current = requestAnimationFrame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return { shown, headerBottom };
}

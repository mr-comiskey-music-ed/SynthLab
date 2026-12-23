import { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** The header is sticky only on wider screens; on phones it scrolls away, so never go above 0. */
export const measureHeader = () =>
  Math.max(0, Math.round(document.querySelector('header')?.getBoundingClientRect().bottom ?? 0));

const FLIGHT_MS = 520;
/** The strip's top margin (mt-1.5), so it sits just clear of the header. */
const STRIP_GAP = 6;
/** Scroll this much further back before the strip returns to the box, so it can't flicker at the edge. */
const RETURN_SLACK = 24;

/**
 * The "Try it" box pops out into a slim strip pinned under the header. It happens as soon as the box
 * scrolls up to where the strip sits, so the student sees it leave the box, and it goes back the same way.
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
      const line = hb + STRIP_GAP + (stripRef.current?.offsetHeight ?? 52);
      const top = box.getBoundingClientRect().top;
      setShown((was) => top < line + (was ? RETURN_SLACK : 0));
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
  const flight = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    if (wasShown.current === shown) return;
    wasShown.current = shown;
    const box = boxRef.current;
    const strip = stripRef.current;
    const shell = shellRef.current;
    if (!box || !strip || !shell || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rect = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` };
    };
    // Turned around mid-flight: carry on from wherever the outline is now.
    const midFlight = flight.current.some((a) => a.playState === 'running');
    const from = rect(midFlight ? shell : shown ? box : strip);
    const to = rect(shown ? strip : box);
    flight.current.forEach((a) => a.cancel());

    const timing = { duration: FLIGHT_MS, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' };
    flight.current = [
      shell.animate([{ ...from, opacity: 1 }, { ...to, opacity: 1, offset: 0.7 }, { ...to, opacity: 0 }], timing),
      strip.animate(
        shown ? [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }],
        timing
      ),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  useEffect(() => () => flight.current.forEach((a) => a.cancel()), []);

  return { shown, headerBottom };
}

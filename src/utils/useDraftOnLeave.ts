import { useEffect, useRef } from 'react';
import { SynthParams } from '../types';

/**
 * Hands over the patch on the synth when a screen closes (another quest, another tab), so the student's
 * work-in-progress can be kept for when they come back.
 */
export function useDraftOnLeave(params: SynthParams, keep: (p: SynthParams) => void) {
  const latest = useRef({ params, keep });
  latest.current = { params, keep };
  useEffect(() => {
    const atStart = latest.current.params;
    return () => {
      const { params: p, keep: k } = latest.current;
      if (p !== atStart) k({ ...p }); // nothing has been put on the synth here yet
    };
  }, []);
}

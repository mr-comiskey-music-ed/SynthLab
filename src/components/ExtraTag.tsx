import React from 'react';

/** Marks a task the teacher's assignment link didn't pick: still open to anyone, but not part of the grade. */
export const ExtraTag: React.FC = () => (
  <span className="ml-2 px-1.5 py-0.5 rounded border border-white/20 text-[11px] font-mono text-slate-300 whitespace-nowrap" title="Your teacher's assignment link didn't pick this one">
    extra, not graded
  </span>
);

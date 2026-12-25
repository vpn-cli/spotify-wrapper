import React from 'react';

/** The small face on the label: awake while the record turns, asleep when it stops. */
export const RecordFace = ({ isAwake }: { isAwake: boolean }) => (
  <svg className="vinyl-label-face" data-state={isAwake ? 'awake' : 'asleep'} viewBox="0 0 32 32" aria-hidden="true">
    <ellipse className="vinyl-face-blush" cx="7.6" cy="19.4" rx="2.7" ry="1.6" />
    <ellipse className="vinyl-face-blush" cx="24.4" cy="19.4" rx="2.7" ry="1.6" />
    <g className="vinyl-face-awake">
      <circle cx="11" cy="15" r="1.9" />
      <circle cx="21" cy="15" r="1.9" />
    </g>
    <g className="vinyl-face-asleep">
      <path d="M8.8 15.2q2.2 2 4.4 0" />
      <path d="M18.8 15.2q2.2 2 4.4 0" />
    </g>
    <path className="vinyl-face-mouth" d="M13.4 19.3q2.6 2.6 5.2 0" />
  </svg>
);

/** The tonearm is down on the record while it plays, and parked at the side when it does not. */
export const Tonearm = ({ isDown }: { isDown: boolean }) => (
  <div aria-hidden="true" className="vinyl-tonearm" data-state={isDown ? 'playing' : 'parked'}>
    <span className="vinyl-tonearm-base" />
    <svg className="vinyl-tonearm-arm" viewBox="0 0 40 104" focusable="false">
      <rect className="vinyl-arm-keyline" x="12.5" y="0.5" width="15" height="13" rx="5.5" />
      <rect className="vinyl-arm-weight" x="14" y="2" width="12" height="10" rx="4" />
      <path className="vinyl-arm-edge" d="M20 20V66L15.5 82" />
      <path className="vinyl-arm-tube" d="M20 20V66L15.5 82" />
      <g transform="rotate(15.7 13.3 89.7)">
        <path className="vinyl-arm-lift" d="M18 84.5h7" />
        <rect className="vinyl-arm-keyline" x="5.3" y="78.2" width="16" height="23" rx="6.5" />
        <rect className="vinyl-arm-paper" x="6.3" y="79.2" width="14" height="21" rx="5.5" />
        <rect className="vinyl-arm-head" x="8.3" y="81.2" width="10" height="17" rx="3.8" />
        <rect className="vinyl-arm-shine" x="10" y="83.2" width="2.2" height="6.5" rx="1.1" />
      </g>
    </svg>
    <span className="vinyl-tonearm-cap" />
    {/* Two sparkles where the needle lands. They play once for each needle drop. */}
    <svg className="vinyl-spark" viewBox="0 0 20 20" focusable="false">
      <path d="M10 1C10.7 6.4 13.6 9.3 19 10C13.6 10.7 10.7 13.6 10 19C9.3 13.6 6.4 10.7 1 10C6.4 9.3 9.3 6.4 10 1Z" />
    </svg>
    <svg className="vinyl-spark vinyl-spark-small" viewBox="0 0 20 20" focusable="false">
      <path d="M10 1C10.7 6.4 13.6 9.3 19 10C13.6 10.7 10.7 13.6 10 19C9.3 13.6 6.4 10.7 1 10C6.4 9.3 9.3 6.4 10 1Z" />
    </svg>
  </div>
);

/** The record player before the first song: a plain pink record, asleep, with the arm parked. Decoration only. */
export const RestingRecord = () => (
  <div aria-hidden="true" data-testid="np-resting-record" className="relative w-full h-full flex items-center justify-center">
    <span className="vinyl-platter" />
    <div className="relative w-4/5 h-4/5 z-10 rounded-full border-4 border-white vinyl-disc-glow vinyl-blank">
      <span className="vinyl-grooves vinyl-blank-grooves" />
      <div className="absolute top-1/2 left-1/2 w-[30%] h-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center vinyl-label">
        <RecordFace isAwake={false} />
      </div>
    </div>
    <Tonearm isDown={false} />
  </div>
);

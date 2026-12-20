import React from "react";

export const RowIconSprite = React.memo(function RowIconSprite() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="absolute w-0 h-0 overflow-hidden pointer-events-none"
    >
      <defs>
        <symbol
          id="mw-icon-queue"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="3" y1="6" x2="15" y2="6" />
          <line x1="3" y1="12" x2="15" y2="12" />
          <line x1="3" y1="18" x2="11" y2="18" />
          <line x1="18" y1="14" x2="18" y2="20" />
          <line x1="15" y1="17" x2="21" y2="17" />
        </symbol>
        <symbol
          id="mw-icon-plus"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </symbol>
        <symbol
          id="mw-icon-close"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
          <line x1="17.5" y1="6.5" x2="6.5" y2="17.5" />
        </symbol>
      </defs>
    </svg>
  );
});

/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { haptic } from "@/lib/haptics";
import { closeInstallGuide, useInstallState } from "./installStore";
import { installGuideFor, type StepIcon } from "./installSteps";
import "./install.css";

const ICONS: Record<StepIcon, React.ReactNode> = {
  share: <path d="M12 15V3.5M8 7l4-4 4 4M7.5 10.5H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" />,
  dots: <path d="M12 5.5h.01M12 12h.01M12 18.5h.01" strokeWidth="3.6" />,
  dotsWide: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3.6" />,
  lines: <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  add: <path d="M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5ZM12 8.5v7M8.5 12h7" />,
  roundArrow: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8.5 10.5 12 14l3.5-3.5" />,
  toggle: (
    <>
      <path d="M8 6.5h8a5.5 5.5 0 0 1 0 11H8a5.5 5.5 0 0 1 0-11Z" />
      <circle cx="16" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </>
  ),
  link: <path d="M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />,
  addressBar: <path d="M20.5 13v4a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2H11M9 22h6M17 3v7M13.8 7.2 17 10.4l3.2-3.2" />,
  file: <path d="M6.5 3.5h7l4 4v13h-11zM13 3.8V8h4.2" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  compass: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.5 8.5l-2 5-5 2 2-5z" />,
};

function Glyph({ name, size }: { name: StepIcon; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** The address stands beside the button as plain text, for an app whose browser does not let a page copy. */
function CopyLink() {
  const [state, setState] = React.useState<"ready" | "copied" | "refused">("ready");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/`);
      setState("copied");
      haptic("success");
    } catch {
      setState("refused");
    }
  };
  return (
    <span className="mw-guide-copy">
      <span className="mw-guide-address">{window.location.host}</span>
      <button type="button" onClick={copy} className="mw-guide-copy-button">
        <span key={state} className="mw-guide-copy-word" aria-live="polite">
          {state === "ready" ? "Copy" : state === "copied" ? "Copied" : "Hold the link"}
        </span>
      </button>
    </span>
  );
}

/** The steps for a browser that has no install prompt (each one on an iPhone). Mounted once; `installApp()` opens it. */
export function InstallGuideSheet() {
  const { isGuideOpen } = useInstallState();
  const guide = typeof navigator === "undefined" ? null : installGuideFor(navigator.userAgent, navigator.maxTouchPoints);

  return (
    <ResponsiveSheet
      open={isGuideOpen}
      onOpenChange={(open) => !open && closeInstallGuide()}
      breakpoint="lg"
      title="Install punkrose"
      closeButtonAriaLabel="Close install steps"
      backdropClassName="bg-black/45 backdrop-blur-xs"
      popupClassName="max-w-lg lg:max-w-md mx-auto border-2 border-[var(--color-muted)] max-lg:border-b-0 bg-[var(--color-bg)]"
      headerClassName="pt-2.5 pb-2 px-4 lg:py-3 border-b border-[var(--color-muted)]/40 bg-white/75"
      titleClassName="font-pixel text-title font-bold text-[var(--color-dark)]"
      bodyClassName="p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="mw-guide font-pixel">
        <div className="mw-guide-app">
          <img src="/icons/app/icon-192.png" alt="" width={64} height={64} className="mw-install-icon" />
          <p>
            {guide?.intro ??
              (guide?.place === "computer"
                ? "punkrose gets its own window and an icon on this computer."
                : "punkrose gets its own icon and opens full screen, without the browser around it.")}
          </p>
        </div>
        <ol className="mw-guide-steps">
          {guide?.steps.map(({ icon, text, note, copiesLink }, index) => (
            <li key={text} style={{ "--i": index } as React.CSSProperties}>
              <span className="mw-guide-icon">
                <Glyph name={icon} size={24} />
              </span>
              <span className="mw-guide-words">
                <span>{text}</span>
                {note && (
                  <span className="mw-guide-note">
                    <Glyph name={note.icon} size={15} />
                    <span>{note.text}</span>
                  </span>
                )}
                {copiesLink && <CopyLink />}
              </span>
            </li>
          ))}
        </ol>
        {guide?.hint && <p className="mw-guide-hint">{guide.hint}</p>}
      </div>
    </ResponsiveSheet>
  );
}

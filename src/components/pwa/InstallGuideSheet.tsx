/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { closeInstallGuide, useInstallState } from "./installStore";
import { installGuideFor, type StepIcon } from "./installSteps";
import "./install.css";

const ICONS: Record<StepIcon, React.ReactNode> = {
  share: <path d="M12 15V3.5M8 7l4-4 4 4M7.5 10.5H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" />,
  dots: <path d="M12 5.5h.01M12 12h.01M12 18.5h.01" strokeWidth="3.6" />,
  lines: <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  add: <path d="M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5ZM12 8.5v7M8.5 12h7" />,
  addressBar: <path d="M20.5 13v4a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2H11M9 22h6M17 3v7M13.8 7.2 17 10.4l3.2-3.2" />,
  file: <path d="M6.5 3.5h7l4 4v13h-11zM13 3.8V8h4.2" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  compass: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.5 8.5l-2 5-5 2 2-5z" />,
};

/** The steps for a browser that has no install prompt. Mounted once; `installApp()` opens it. */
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
      bodyClassName="p-5 pb-7"
    >
      <div className="mw-guide font-pixel">
        <div className="mw-guide-app">
          <img src="/icons/app/icon-192.png" alt="" width={64} height={64} className="mw-install-icon" />
          <p>
            {guide?.place === "computer"
              ? "punkrose gets its own window and an icon on this computer."
              : "punkrose gets its own icon and opens full screen, without the browser around it."}
          </p>
        </div>
        <ol className="mw-guide-steps">
          {guide?.steps.map(({ icon, text }, index) => (
            <li key={text} style={{ "--i": index } as React.CSSProperties}>
              <span className="mw-guide-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {ICONS[icon]}
                </svg>
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </ResponsiveSheet>
  );
}

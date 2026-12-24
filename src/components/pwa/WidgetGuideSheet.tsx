"use client";

import React from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { haptic } from "@/lib/haptics";
import { closeWidgetGuide, copyWhenReady, makeWidgetScript, turnWidgetOff, useWidgetSetup } from "./widgetSetup";
import "./install.css";

const SCRIPTABLE = "https://apps.apple.com/app/scriptable/id1405459188";

type CopyState = "ready" | "working" | "copied" | "again" | "failed";
const COPY_WORDS: Record<CopyState, string> = { ready: "Copy script", working: "One moment", copied: "Copied", again: "Tap to copy", failed: "Try again" };

/** Makes the script with this person's key, and copies it. */
function CopyScript() {
  const [state, setState] = React.useState<CopyState>("ready");
  // One key for as long as the steps are open: a second tap copies the same script.
  const script = React.useRef<Promise<string> | null>(null);

  const copy = async () => {
    if (state === "working") return;
    setState("working");
    script.current ??= makeWidgetScript();
    const made = script.current;
    try {
      await copyWhenReady(made);
      setState("copied");
      haptic("success");
    } catch {
      // The browser refused the late copy, but the script is there: the next tap copies it at once.
      const hasScript = await made.then(() => true, () => false);
      if (!hasScript) script.current = null;
      setState(hasScript ? "again" : "failed");
      haptic("warning");
    }
  };
  return (
    <button type="button" onClick={copy} className="mw-guide-copy-button">
      <span key={state} className="mw-guide-copy-word" aria-live="polite">{COPY_WORDS[state]}</span>
    </button>
  );
}

function TurnOff() {
  const [state, setState] = React.useState<"ready" | "working" | "off" | "failed">("ready");
  const words = { ready: "Turn the widget off", working: "One moment", off: "The widget is off", failed: "That didn't work. Try again" };
  return (
    <button
      type="button"
      className="mw-guide-off"
      aria-live="polite"
      onClick={async () => {
        if (state === "working" || state === "off") return;
        setState("working");
        try {
          await turnWidgetOff();
          setState("off");
        } catch {
          setState("failed");
        }
      }}
    >
      {words[state]}
    </button>
  );
}

/** The steps for the iPhone widget. Mounted once; `openWidgetGuide()` opens it. */
export function WidgetGuideSheet() {
  const isOpen = useWidgetSetup((s) => s.isGuideOpen);
  const steps: { text: React.ReactNode; note?: string; more?: React.ReactNode }[] = [
    { text: <>Install <a href={SCRIPTABLE} target="_blank" rel="noreferrer" className="mw-guide-link">Scriptable</a> from the App Store.</>, note: "It is free, and it draws the widget." },
    { text: "Copy your script.", note: "It holds your own key, so don't share it. A new copy stops the old one.", more: <CopyScript /> },
    { text: "In Scriptable, tap the plus, paste, and name it punkrose." },
    { text: "Hold your Home Screen, tap Edit, then Add Widget, and pick Scriptable." },
    { text: "Hold the new widget, tap Edit Widget, and choose punkrose at Script." },
  ];
  return (
    <ResponsiveSheet
      open={isOpen}
      onOpenChange={(open) => !open && closeWidgetGuide()}
      breakpoint="lg"
      title="iPhone widget"
      closeButtonAriaLabel="Close widget steps"
      backdropClassName="bg-black/45 backdrop-blur-xs"
      popupClassName="max-w-lg lg:max-w-md mx-auto border-2 border-[var(--color-muted)] max-lg:border-b-0 bg-[var(--color-bg)]"
      headerClassName="pt-2.5 pb-2 px-4 lg:py-3 border-b border-[var(--color-muted)]/40 bg-white/75"
      titleClassName="font-pixel text-title font-bold text-[var(--color-dark)]"
      bodyClassName="p-5 pb-6"
    >
      <div className="mw-guide font-pixel">
        <p className="mw-guide-lead">Your song on the Home Screen and the Lock Screen. iOS looks for a new song now and then, so it can be up to an hour late.</p>
        <ol className="mw-guide-steps">
          {steps.map(({ text, note, more }, index) => (
            <li key={index} style={{ "--i": index } as React.CSSProperties}>
              <span className="mw-guide-icon mw-guide-number" aria-hidden="true">{index + 1}</span>
              <span className="mw-guide-words">
                <span>{text}</span>
                {note && <span className="mw-guide-note"><span>{note}</span></span>}
                {more && <span className="mw-guide-copy">{more}</span>}
              </span>
            </li>
          ))}
        </ol>
        <TurnOff />
      </div>
    </ResponsiveSheet>
  );
}

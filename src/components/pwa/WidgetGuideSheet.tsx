"use client";

import React from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { haptic } from "@/lib/haptics";
import { ANDROID_APP, isInAndroidApp } from "./androidApp";
import { installApp, useInstallState } from "./installStore";
import { allowWidgetButtons, closeWidgetGuide, comeBackFromWidgetLogin, copyWhenReady, makeAndroidLink, makeWidgetScript, readWidgetButtons, turnWidgetOff, useWidgetSetup, widgetPhoneOf, type WidgetButtons } from "./widgetSetup";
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

type ConnectState = "ready" | "working" | "open" | "failed";
const CONNECT_WORDS: Record<ConnectState, string> = { ready: "Add the widget", working: "One moment", open: "Pick another look", failed: "Try again" };

/** Gives the Android app this person's key. The app then shows its widgets, and one tap adds one. */
function ConnectApp() {
  const [state, setState] = React.useState<ConnectState>("ready");
  // One key for as long as the steps are open: a second tap opens the app with the same one.
  const link = React.useRef<string | null>(null);

  const connect = async () => {
    if (state === "working") return;
    setState("working");
    try {
      link.current ??= await makeAndroidLink();
      setState("open");
      window.location.assign(link.current);
    } catch {
      setState("failed");
      haptic("warning");
    }
  };
  return (
    <button type="button" onClick={connect} className="mw-guide-copy-button">
      <span key={state} className="mw-guide-copy-word" aria-live="polite">{CONNECT_WORDS[state]}</span>
    </button>
  );
}

const ALLOW_NOTES: Record<string, string> = {
  cancelled: "You said no at Spotify. Tap the button to try again.",
  "other-account": "That was another Spotify account. Pick the one that you use in punkrose.",
  error: "That didn't work. Please try again.",
};

/** The step for Back, Pause and Next on the widget: its own small Spotify login. Null when this server has no such login. */
function useButtonsStep(isWanted: boolean): Guide["steps"][number] | null {
  const [buttons, setButtons] = React.useState<WidgetButtons>("off");
  const outcome = useWidgetSetup((s) => s.loginOutcome);

  React.useEffect(comeBackFromWidgetLogin, []);
  React.useEffect(() => {
    if (!isWanted) return;
    let isOver = false;
    readWidgetButtons().then((now) => !isOver && setButtons(now), () => {});
    return () => {
      isOver = true;
    };
  }, [isWanted]);

  if (buttons === "off") return null;
  if (buttons === "on") return { text: "The buttons on the widget work.", note: "Back, Pause and Next need music in punkrose or in the Spotify app." };
  return {
    text: "Let the buttons on the widget work.",
    note: ALLOW_NOTES[outcome ?? ""] ?? "Spotify asks you once more. This second login can only see and control what plays. punkrose keeps it locked, and turning the widget off deletes it.",
    more: <button type="button" onClick={allowWidgetButtons} className="mw-guide-copy-button">Allow the buttons</button>,
  };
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

interface Guide {
  title: string;
  lead: string;
  steps: { text: React.ReactNode; note?: string; more?: React.ReactNode }[];
}
const IPHONE: Guide = {
  title: "iPhone widget",
  lead: "Your song on the Home Screen and the Lock Screen. iOS looks for a new song only now and then. On the two larger sizes, tap the round arrow to see the song of now.",
  steps: [
    { text: <>Install <a href={SCRIPTABLE} target="_blank" rel="noreferrer" className="mw-guide-link">Scriptable</a> from the App Store.</>, note: "It is free, and it draws the widget." },
    { text: "Copy your script.", note: "It holds your own key, so don't share it. Copy it only once: a new copy stops the old one.", more: <CopyScript /> },
    { text: "In Scriptable, tap the plus. Select all the text there and paste your script over it. Tap the title at the top and name it punkrose.", note: "An older punkrose script there no longer works, so delete it." },
    { text: "Hold an empty place on your Home Screen. Tap Edit, then Add Widget. On iOS 17, tap the plus. Pick Scriptable, choose a size, tap Add Widget, then Done." },
    { text: "Hold the new widget, tap Edit Widget, and choose punkrose at Script.", note: "Leave When Interacting as it is." },
    { text: "For the Lock Screen: hold it, tap Customize, choose Lock Screen, tap the row below the clock and pick Scriptable. Then tap the new widget and choose punkrose." },
  ],
};
/** For an iPhone or iPad where punkrose runs in the browser. Safari can't tell if the icon is there already. */
const addPunkrose = (isIphone: boolean): Guide["steps"][number] => ({
  text: "Add punkrose to your Home Screen, if it isn't there yet.",
  note: `Then open it there and go on with these steps: More, then iPhone widget.${isIphone ? "" : " On an iPad, hold it upright to see More."}`,
  more: <button type="button" onClick={() => { closeWidgetGuide(); void installApp(); }} className="mw-guide-copy-button">Show me how</button>,
});
const ANDROID_APP_GUIDE: Guide = {
  title: "Install punkrose",
  lead: "One app: punkrose in full screen, and its widgets for your Home Screen.",
  steps: [
    { text: "Tap Download, then Download anyway. Open the file from Chrome's Downloads.", note: "It comes from punkrose, not from the Play Store. Android first asks you to allow installs from Chrome: turn that on, go back and tap Install. If Play Protect stops it, tap More details, then Install anyway.", more: <a href={ANDROID_APP} download className="mw-guide-copy-button">Download</a> },
    { text: "Open the new punkrose. If it asks, log in once more." },
    { text: "For the widget, open More there and tap Android widget." },
    { text: "Remove the old punkrose icon and the old widget app, if you have them." },
  ],
};
const ANDROID_WIDGET: Guide = {
  title: "Android widget",
  lead: "Your song, with Back, Pause and Next. The large one also brings a memory every day.",
  steps: [
    { text: "Tap Add the widget, then pick the look you like. Android then asks to add it.", note: "The app gets its own key for your song. It never sees your Spotify login.", more: <ConnectApp /> },
    { text: "Hold the widget and pull its edge to change its size.", note: "Each size has its own look." },
  ],
};
function guideOfThisPhone(): Guide {
  if (widgetPhoneOf(globalThis.navigator?.userAgent ?? "") !== "android") return IPHONE;
  return isInAndroidApp() ? ANDROID_WIDGET : ANDROID_APP_GUIDE;
}

/** The steps for the widget of this phone. Mounted once; `openWidgetGuide()` opens it. */
export function WidgetGuideSheet() {
  const isOpen = useWidgetSetup((s) => s.isGuideOpen);
  const guide = guideOfThisPhone();
  const { title, lead } = guide;
  const buttonsStep = useButtonsStep(isOpen && guide === IPHONE);
  const { isInstalled } = useInstallState();
  // Before the script: Spotify opens in this tab, and a copied script would wait.
  const steps = buttonsStep ? [guide.steps[0], buttonsStep, ...guide.steps.slice(1)] : [...guide.steps];
  if (guide === IPHONE && !isInstalled) steps.unshift(addPunkrose(/iPhone|iPod/.test(navigator.userAgent)));
  return (
    <ResponsiveSheet
      open={isOpen}
      onOpenChange={(open) => !open && closeWidgetGuide()}
      breakpoint="lg"
      title={title}
      closeButtonAriaLabel="Close widget steps"
      backdropClassName="bg-black/45 backdrop-blur-xs"
      popupClassName="max-w-lg lg:max-w-md mx-auto border-2 border-[var(--color-muted)] max-lg:border-b-0 bg-[var(--color-bg)]"
      headerClassName="pt-2.5 pb-2 px-4 lg:py-3 border-b border-[var(--color-muted)]/40 bg-white/75"
      titleClassName="font-pixel text-title font-bold text-[var(--color-dark)]"
      bodyClassName="p-5 pb-6"
    >
      <div className="mw-guide font-pixel">
        <p className="mw-guide-lead">{lead}</p>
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

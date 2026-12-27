/** The words and the drawn icon for one step of an install without a prompt. */
export type StepIcon =
  | "share" | "dots" | "dotsWide" | "lines" | "add" | "roundArrow" | "toggle" | "link"
  | "addressBar" | "file" | "check" | "compass";

export interface InstallStep {
  icon: StepIcon;
  text: string;
  /** What to do when the screen looks different. */
  note?: { icon: StepIcon; text: string };
  /** Shows the address of this page with a Copy button. */
  copiesLink?: true;
}

export interface InstallGuide {
  /** Where the app goes: decides the first sentence. */
  place: "phone" | "computer";
  /** Replaces the first sentence. */
  intro?: string;
  steps: InstallStep[];
  /** One last line, for the most common problem. */
  hint?: string;
}

const NOT_IN_THE_LIST = { icon: "roundArrow", text: "Not there? Tap View More, or scroll down." } as const;

/** A browser inside another app has no install. Its menus have a different name in each app, so the link moves by hand. */
function insideAnotherApp(browser: "Safari" | "Chrome"): InstallGuide {
  return {
    place: "phone",
    intro: `The browser inside this app can't install punkrose. ${browser} can.`,
    steps: [
      { icon: "link", text: "Copy the link.", copiesLink: true },
      { icon: "compass", text: `Open ${browser}, paste the link and go.` },
      { icon: "add", text: "Tap Install punkrose there, and you see the next steps." },
    ],
  };
}

function safariOnTouch(version: number, isIphone: boolean): InstallGuide {
  const hasWebAppSwitch = version >= 26;
  const lastStep: InstallStep = hasWebAppSwitch
    ? { icon: "toggle", text: "Leave Open as Web App on, then tap Add." }
    : { icon: "check", text: "Tap Add." };

  if (!isIphone) {
    return {
      place: "phone",
      steps: [
        { icon: "share", text: "Tap Share, the square with the arrow, in Safari's bar.", note: { icon: "dotsWide", text: "Not there? Tap the three dots or lines first." } },
        { icon: "add", text: "Tap Add to Home Screen.", note: NOT_IN_THE_LIST },
        lastStep,
      ],
    };
  }
  if (!hasWebAppSwitch) {
    return {
      place: "phone",
      steps: [
        { icon: "share", text: "Tap Share, the square with the arrow, at the bottom of Safari." },
        { icon: "add", text: "Scroll down and tap Add to Home Screen." },
        lastStep,
      ],
    };
  }
  // The person can choose where Safari's bar is. Two of the three choices show the Share button at once.
  const shareInTheBar = { icon: "share", text: "Or tap Share, if you see it in the bar." } as const;
  return {
    place: "phone",
    steps: [
      version >= 27
        ? { icon: "lines", text: "Tap the three lines next to the address, then Share.", note: shareInTheBar }
        : { icon: "dotsWide", text: "Tap the three dots next to the address, then Share.", note: shareInTheBar },
      { icon: "add", text: "Tap View More, then Add to Home Screen.", note: { icon: "roundArrow", text: "View More is the round arrow." } },
      lastStep,
    ],
    hint: "Not in the list? Scroll to its end, tap Edit Actions and add it.",
  };
}

/** An iPhone or iPad. An iPad says that it is a Mac, but a Mac has no touch screen. */
export const isAppleTouch = (userAgent: string, touchPoints = 0): boolean =>
  /iPhone|iPod|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);

/**
 * The steps for the browser that is in use. The menu names are the browsers' own, and they change now and
 * then. Safari 26 and 27: support.apple.com/guide/iphone/iphea86e5236 (the version number is true in
 * "Version/27", not in "iPhone OS 18_6", which Safari no longer changes). Chrome on Android:
 * support.google.com/chrome/answer/9658361. Firefox: support.mozilla.org.
 */
export function installGuideFor(userAgent: string, touchPoints = 0): InstallGuide {
  const has = (pattern: RegExp) => pattern.test(userAgent);
  const isIphone = has(/iPhone|iPod/);

  if (isAppleTouch(userAgent, touchPoints)) {
    // Only a real browser has "Safari/" in its name: the page view inside an app leaves it out.
    if (has(/Instagram|FBAN|FBAV|Line\/|Snapchat|TikTok|musical_ly|GSA\//) || !has(/Safari\//)) return insideAnotherApp("Safari");
    if (has(/CriOS/)) {
      return {
        place: "phone",
        steps: [
          { icon: "share", text: "Tap Share, at the right end of the address." },
          { icon: "add", text: "Tap Add to Home Screen.", note: NOT_IN_THE_LIST },
          { icon: "check", text: "Tap Add." },
        ],
      };
    }
    if (has(/FxiOS|EdgiOS|OPT\/|DuckDuckGo|Ddg\//)) {
      return {
        place: "phone",
        steps: [
          { icon: "lines", text: "Open the menu and tap Share." },
          { icon: "add", text: "Tap Add to Home Screen.", note: NOT_IN_THE_LIST },
          { icon: "check", text: "Tap Add." },
        ],
      };
    }
    return safariOnTouch(Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0), isIphone);
  }

  if (has(/Android/)) {
    if (has(/; wv\)|Instagram|FBAN|FBAV|Line\/|Snapchat|musical_ly/)) return insideAnotherApp("Chrome");
    if (has(/SamsungBrowser/)) {
      return {
        place: "phone",
        steps: [
          { icon: "lines", text: "Open the menu, at the bottom right." },
          { icon: "add", text: "Tap Add page to, then Home screen." },
          { icon: "check", text: "Tap Add." },
        ],
      };
    }
    return {
      place: "phone",
      steps: [
        { icon: "dots", text: "Tap the three dots next to the address." },
        has(/Firefox/)
          ? { icon: "add", text: "Tap Install, or Add to Home screen." }
          : { icon: "add", text: "Tap Install and create shortcut.", note: { icon: "add", text: "An older Chrome says Add to Home screen." } },
        { icon: "check", text: has(/Firefox/) ? "Tap Add." : "Tap Install." },
      ],
    };
  }

  if (has(/Chrome\//)) {
    // Edge, Opera and Brave have the same icon in the same place.
    return {
      place: "computer",
      steps: [
        { icon: "addressBar", text: "Click the install icon, at the end of the address bar." },
        { icon: "check", text: "Click Install." },
      ],
    };
  }
  if (has(/Macintosh/) && has(/Safari\//)) {
    return {
      place: "computer",
      steps: [
        { icon: "file", text: "Open the File menu." },
        { icon: "add", text: "Click Add to Dock." },
        { icon: "check", text: "Click Add." },
      ],
    };
  }
  return {
    place: "computer",
    steps: [
      { icon: "compass", text: "Open this page in Chrome or Edge. This browser can't install it." },
      { icon: "addressBar", text: "Click the install icon, at the end of the address bar." },
      { icon: "check", text: "Click Install." },
    ],
  };
}

/** The words and the drawn icon for one step of an install without a prompt. */
export type StepIcon = "share" | "dots" | "lines" | "add" | "addressBar" | "file" | "check" | "compass";

export interface InstallStep {
  icon: StepIcon;
  text: string;
}

export interface InstallGuide {
  /** Where the app goes: decides the words on the buttons. */
  place: "phone" | "computer";
  steps: InstallStep[];
}

const ADD_ON_IPHONE: InstallStep[] = [
  { icon: "add", text: "Scroll down and tap Add to Home Screen." },
  { icon: "check", text: "Tap Add. punkrose is now on your Home Screen." },
];

/**
 * The steps for the browser that is in use. The menu names are the browsers' own. They change now and then:
 * Chrome's come from support.google.com/chrome/answer/9658361, Firefox's from support.mozilla.org.
 */
export function installGuideFor(userAgent: string, touchPoints = 0): InstallGuide {
  const has = (pattern: RegExp) => pattern.test(userAgent);
  // An iPad says that it is a Mac. A Mac has no touch screen.
  const isAppleTouch = has(/iPhone|iPad|iPod/) || (has(/Macintosh/) && touchPoints > 1);

  if (isAppleTouch) {
    if (has(/Instagram|FBAN|FBAV|Line\//)) {
      return {
        place: "phone",
        steps: [{ icon: "compass", text: "Open this page in Safari. This app's own browser can't install it." }, ...ADD_ON_IPHONE],
      };
    }
    if (has(/CriOS|EdgiOS/)) {
      return { place: "phone", steps: [{ icon: "share", text: "Tap Share, at the end of the address bar." }, ...ADD_ON_IPHONE] };
    }
    if (has(/FxiOS/)) {
      return { place: "phone", steps: [{ icon: "lines", text: "Open the menu and tap Share." }, ...ADD_ON_IPHONE] };
    }
    return {
      place: "phone",
      steps: [{ icon: "share", text: "Tap Share in Safari's bar. If you don't see it, tap the three dots first." }, ...ADD_ON_IPHONE],
    };
  }

  if (has(/Android/)) {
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
        {
          icon: "add",
          text: has(/Firefox/)
            ? "Tap Install, or Add to Home screen."
            : "Tap Install and create shortcut. An older Chrome says Add to Home screen.",
        },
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

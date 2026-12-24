"use client";

import { create } from "zustand";

/** The state of the "iPhone widget" steps. The key itself is never kept: it goes into the copied script only. */
interface WidgetSetup {
  isGuideOpen: boolean;
  /** Counts the keys made on this page, so that the song goes to a new widget at once. */
  keysMade: number;
}
export const useWidgetSetup = create<WidgetSetup>(() => ({ isGuideOpen: false, keysMade: 0 }));

export const openWidgetGuide = () => useWidgetSetup.setState({ isGuideOpen: true });
export const closeWidgetGuide = () => useWidgetSetup.setState({ isGuideOpen: false });

/** The widget needs an app that exists only for the iPhone. */
export const isIphone = (userAgent: string) => /iPhone|iPod/.test(userAgent);

/** The widget script with a new key of this person in it. The key before it stops. */
export async function makeWidgetScript(): Promise<string> {
  const page = await fetch("/widget/punkrose-widget.js");
  if (!page.ok) throw new Error(`The script did not load: ${page.status}`);
  const script = await page.text();
  const answer = await fetch("/api/widget/key", { method: "POST" });
  if (!answer.ok) throw new Error(`No key: ${answer.status}`);
  const { key } = (await answer.json()) as { key: string };
  const ready = script
    .replace('const KEY = "";', `const KEY = "${key}";`)
    .replace(/const SITE = "[^"]*";/, `const SITE = "${window.location.origin}";`);
  if (!ready.includes(key)) throw new Error("The script has no place for the key");
  useWidgetSetup.setState((state) => ({ keysMade: state.keysMade + 1 }));
  return ready;
}

export async function turnWidgetOff(): Promise<void> {
  const answer = await fetch("/api/widget/key", { method: "DELETE" });
  if (!answer.ok) throw new Error(`The key was not taken back: ${answer.status}`);
}

/**
 * Safari lets a page copy only inside the tap itself, and the key comes later. So Safari gets the promise
 * of the text (ClipboardItem). It must be called in the tap, before any `await`.
 */
export function copyWhenReady(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    const blob = text.then((ready) => new Blob([ready], { type: "text/plain" }));
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
  }
  return text.then((ready) => navigator.clipboard.writeText(ready));
}

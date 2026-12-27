"use client";

import React from "react";
import { create } from "zustand";
import { askWithLogin } from "@/lib/askWithLogin";
import { ANDROID_APP, ANDROID_PACKAGE } from "./androidApp";
import { isAppleTouch } from "./installSteps";

/** The state of the widget steps. The key itself is never kept: it goes into the copied script or the Android app only. */
interface WidgetSetup {
  isGuideOpen: boolean;
  /** Counts the keys made on this page, so that the song goes to a new widget at once. */
  keysMade: number;
  /** What happened at Spotify after "Allow the buttons". */
  loginOutcome: string | null;
}
export const useWidgetSetup = create<WidgetSetup>(() => ({ isGuideOpen: false, keysMade: 0, loginOutcome: null }));

export const openWidgetGuide = () => useWidgetSetup.setState({ isGuideOpen: true });
export const closeWidgetGuide = () => useWidgetSetup.setState({ isGuideOpen: false });

export type WidgetPhone = "iphone" | "android";
/** Each kind of phone has its own way to a widget, and an iPad has the one of the iPhone. A computer has none. */
export const widgetPhoneOf = (userAgent: string, touchPoints = 0): WidgetPhone | null =>
  isAppleTouch(userAgent, touchPoints) ? "iphone" : /Android/.test(userAgent) ? "android" : null;

async function newKey(phone: WidgetPhone): Promise<string> {
  const answer = await askWithLogin(() => fetch(`/api/widget/key?phone=${phone}`, { method: "POST" }));
  if (!answer.ok) throw new Error(`No key: ${answer.status}`);
  const { key } = (await answer.json()) as { key: string };
  return key;
}
const countKey = () => useWidgetSetup.setState((state) => ({ keysMade: state.keysMade + 1 }));

/** The widget script with a new key of this person in it. The key before it stops. */
export async function makeWidgetScript(): Promise<string> {
  const page = await fetch("/widget/punkrose-widget.js");
  if (!page.ok) throw new Error(`The script did not load: ${page.status}`);
  const script = await page.text();
  const key = await newKey("iphone");
  const ready = script
    .replace('const KEY = "";', `const KEY = "${key}";`)
    .replace(/const SITE = "[^"]*";/, `const SITE = "${window.location.origin}";`);
  if (!ready.includes(key)) throw new Error("The script has no place for the key");
  countKey();
  return ready;
}

/**
 * Opens the Android app and gives it a new key of this person. The key is an extra for that one app, not a part
 * of an address. Without the app, Chrome goes to the fallback: a download, so the music on this page plays on.
 */
export async function makeAndroidLink(): Promise<string> {
  const key = await newKey("android");
  countKey();
  const fallback = encodeURIComponent(window.location.origin + ANDROID_APP);
  return `intent://connect#Intent;scheme=punkrose;package=${ANDROID_PACKAGE};S.key=${key};S.browser_fallback_url=${fallback};end`;
}

/** May the buttons of the widget control the music? `off`: this server does not offer it. */
export type WidgetButtons = "off" | "ask" | "on";
export async function readWidgetButtons(): Promise<WidgetButtons> {
  const answer = await askWithLogin(() => fetch("/api/widget/key"));
  const { buttons } = answer.ok ? ((await answer.json()) as { buttons?: string }) : {};
  return buttons === "ask" || buttons === "on" ? buttons : "off";
}

/** Spotify asks the person once more. Then this page opens again, with the outcome in its address. */
export function allowWidgetButtons(): void {
  window.location.href = "/api/widget/login";
}

/** After `allowWidgetButtons`: opens the steps again, because the person left them for Spotify. */
export function comeBackFromWidgetLogin(): void {
  const url = new URL(window.location.href);
  const loginOutcome = url.searchParams.get("widget_login");
  if (!loginOutcome) return;
  // Without this, the steps would open after every refresh.
  url.searchParams.delete("widget_login");
  window.history.replaceState(window.history.state, "", url.toString());
  useWidgetSetup.setState({ isGuideOpen: true, loginOutcome });
}

const WANTS_STEPS = "punkrose_widget_steps";
/**
 * A widget with an old script opens `/?widget=steps`. The steps need the person's key, so they wait for the login.
 * Spotify comes back to another address, so this tab remembers the wish.
 */
export function useWidgetStepsFromAddress(isLoggedIn: boolean): void {
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const isAsked = url.searchParams.get("widget") === "steps";
    if (isAsked) {
      // Without this, the steps would open after every refresh.
      url.searchParams.delete("widget");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    try {
      if (isAsked) window.sessionStorage.setItem(WANTS_STEPS, "1");
      if (!isLoggedIn || !window.sessionStorage.getItem(WANTS_STEPS)) return;
      window.sessionStorage.removeItem(WANTS_STEPS);
    } catch {
      // Without storage only a person who is logged in gets the steps.
      if (!isAsked || !isLoggedIn) return;
    }
    openWidgetGuide();
  }, [isLoggedIn]);
}

export async function turnWidgetOff(): Promise<void> {
  const answer = await askWithLogin(() => fetch("/api/widget/key", { method: "DELETE" }));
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

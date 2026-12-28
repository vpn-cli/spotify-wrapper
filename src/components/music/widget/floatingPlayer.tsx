"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { WidgetPlayer } from "./WidgetPlayer";

/** The size of the card in its own small window. The browser remembers what the person makes of it. */
const SIZE = { width: 440, height: 190 };
const STYLES_WAIT_MS = 8000;

interface FloatingWindows {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

let floating: Window | null = null;
let isOpening = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const floatingWindows = () =>
  (globalThis as unknown as { documentPictureInPicture?: FloatingWindows }).documentPictureInPicture;

/** Chrome and Edge from 116, Firefox from 151, all on computers. */
export const canFloat = () => Boolean(floatingWindows());

export const closeFloatingPlayer = () => floating?.close();

/** Must come from a click: no browser opens this window by itself. */
export async function openFloatingPlayer() {
  const api = floatingWindows();
  if (!api || floating || isOpening) return;
  isOpening = true;
  try {
    const made = await api.requestWindow(SIZE);
    await dress(made);
    if (made.closed) return;
    made.addEventListener("pagehide", () => {
      floating = null;
      tell();
    });
    floating = made;
    tell();
  } catch (error) {
    console.warn("[floating player] The browser did not open the window:", error);
  } finally {
    isOpening = false;
  }
}

/** The small window starts empty: it gets the styles, the fonts and the language of the page. */
async function dress(target: Window) {
  const page = target.document;
  page.title = document.title;
  page.documentElement.lang = document.documentElement.lang;
  page.body.className = document.body.className;
  page.body.style.margin = "0";
  followColors(target);
  const arrivals = [...document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style')].map((style) => {
    const copy = page.importNode(style, true);
    const arrived = style.tagName === "LINK" ? new Promise((done) => (copy.onload = copy.onerror = done)) : null;
    page.head.append(copy);
    return arrived;
  });
  // The card waits for its styles: they are in the browser's store, so that takes no time. An empty window for a
  // moment is better than a card without styles.
  await Promise.race([Promise.all(arrivals), new Promise((done) => setTimeout(done, STYLES_WAIT_MS))]);
}

/** The album colors are variables on <html>. They change with each song. */
function followColors(target: Window) {
  const from = document.documentElement, to = target.document.documentElement;
  const copy = () => {
    to.className = from.className;
    to.style.cssText = from.style.cssText;
  };
  copy();
  const watcher = new MutationObserver(copy);
  watcher.observe(from, { attributes: true, attributeFilter: ["class", "style"] });
  target.addEventListener("pagehide", () => watcher.disconnect());
}

export function useFloatingWindow() {
  return useSyncExternalStore(subscribe, () => floating, () => null);
}

/** Draws the small player in its window. It is a part of this page, so there is one player and one song. */
export function FloatingPlayerHost() {
  const target = useFloatingWindow();

  // Without the page there is no sound, so the small window goes with it.
  useEffect(() => () => closeFloatingPlayer(), []);

  if (!target) return null;
  return createPortal(<WidgetPlayer floating={target} />, target.document.body);
}

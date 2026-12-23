"use client";

import { useSyncExternalStore } from "react";
import { haptic } from "@/lib/haptics";
import { useToastStore } from "@/store/toastStore";
import type { InstallPromptEvent } from "./earlyInstallPrompt";

/**
 * One place that knows if punkrose can be installed. The browser offers its install prompt once, at a time
 * it picks, so the offer is kept here for every button (top bar, More drawer, start screen).
 */
export interface InstallState {
  /** The browser's own install prompt, if it offered one. */
  prompt: InstallPromptEvent | null;
  /** The app runs from the home screen, or it was installed a moment ago. */
  isInstalled: boolean;
  /** The sheet with the steps, for a browser without a prompt. */
  isGuideOpen: boolean;
}

const RUNS_INSTALLED = "(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: fullscreen)";
const ON_THE_SERVER: InstallState = { prompt: null, isInstalled: true, isGuideOpen: false };

let state: InstallState = ON_THE_SERVER;
let isListening = false;
const readers = new Set<() => void>();

function set(change: Partial<InstallState>): void {
  state = { ...state, ...change };
  readers.forEach((read) => read());
}

function runsInstalled(): boolean {
  return (
    window.matchMedia?.(RUNS_INSTALLED).matches === true ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function listen(): void {
  if (isListening || typeof window === "undefined") return;
  isListening = true;
  // The prompt may have come before this code loaded: a script in <head> kept it.
  state = { prompt: window.__mwInstallPrompt ?? null, isInstalled: runsInstalled(), isGuideOpen: false };

  window.addEventListener("beforeinstallprompt", (event) => {
    // Without this, Chrome shows its own bar at a time that it picks.
    event.preventDefault();
    set({ prompt: event as InstallPromptEvent, isInstalled: runsInstalled() });
  });
  window.addEventListener("appinstalled", () => {
    window.__mwInstallPrompt = null;
    set({ prompt: null, isInstalled: true, isGuideOpen: false });
    haptic("success");
    useToastStore.getState().showToast({ message: "punkrose is installed" });
  });
  window.matchMedia?.(RUNS_INSTALLED).addEventListener?.("change", () => set({ isInstalled: runsInstalled() }));
}

listen();

function subscribe(read: () => void): () => void {
  readers.add(read);
  return () => readers.delete(read);
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, () => state, () => ON_THE_SERVER);
}

export function closeInstallGuide(): void {
  set({ isGuideOpen: false });
}

/** Shows the browser's install prompt, or the steps where the browser has no prompt. Call it from a tap. */
export async function installApp(): Promise<void> {
  const { prompt } = state;
  if (!prompt) {
    set({ isGuideOpen: true });
    return;
  }
  // The browser accepts one call for each offer.
  window.__mwInstallPrompt = null;
  set({ prompt: null });
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") set({ isInstalled: true });
  } catch (error) {
    console.warn("[Install] The browser's prompt did not open:", error);
    set({ isGuideOpen: true });
  }
}

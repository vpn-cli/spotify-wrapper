/** Chrome's install offer (`beforeinstallprompt`). TypeScript's DOM types do not have it. */
export interface InstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<unknown>;
}

declare global {
  interface Window {
    __mwInstallPrompt?: InstallPromptEvent | null;
  }
}

/** Runs in <head>, because the offer can come before the app's code has loaded. `installStore` picks it up. */
export const KEEP_INSTALL_PROMPT_SCRIPT =
  "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__mwInstallPrompt=e});";

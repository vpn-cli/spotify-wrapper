/** The round × of every sheet, dialog and panel: one look (white paper, an album ring, a lower lip). */
const CLOSE_BUTTON =
  "mw-btn mw-paper-btn mw-paper-hot mw-frame-press rounded-full flex items-center justify-center text-[var(--color-dark)] disabled:opacity-50 shrink-0";

/** For a sheet on a phone: a finger needs 44px. */
export const CLOSE_BUTTON_TOUCH = `${CLOSE_BUTTON} w-11 h-11 min-w-[44px] min-h-[44px]`;
/** For a dialog on a computer. */
export const CLOSE_BUTTON_DESK = `${CLOSE_BUTTON} w-9 h-9 min-w-[36px] min-h-[36px]`;
/** For a panel that both of them show. */
export const CLOSE_BUTTON_FIT = `${CLOSE_BUTTON_TOUCH} lg:w-9 lg:h-9 lg:min-w-[36px] lg:min-h-[36px]`;

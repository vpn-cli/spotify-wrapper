/**
 * State resolution and hotspot utilities for the Hello Kitty Custom Cursor.
 */

export const CURSOR_MODES = [
  "default",
  "hover",
  "press",
  "text",
  "disabled",
  "loading",
  "drag",
  "puzzle",
  "music",
  "polaroid",
  "peel",
  "zoom-out",
  "hidden",
] as const;

export type CursorMode = (typeof CURSOR_MODES)[number];

export type CursorRenderMode = "native" | "dom";
export const CURSOR_RENDER_MODE: CursorRenderMode = "native";

/**
 * Permanent default cursor display size: 32px width (32x23).
 * Aspect ratio of the tightly cropped enamel head is 502:358 (~1.40:1).
 */
export const CURSOR_DISPLAY_WIDTH = 32;
export const CURSOR_DISPLAY_HEIGHT = Math.round(CURSOR_DISPLAY_WIDTH * (358 / 502)); // 23px

/**
 * Click point hotspot for the tightly-cropped Hello Kitty enamel pin icon.
 * Offset from top-left (0,0) so the top-left ear apex lands precisely on the mouse pointer.
 * Ear apex in 502x358 trimmed image is at x=71, y=0.
 */
export const KITTY_CURSOR_HOTSPOT = {
  x: Math.round(CURSOR_DISPLAY_WIDTH * (71 / 502)), // 5px for 32px width
  y: 1, // Ear apex touches top border
};

export const KITTY_PUZZLE_SOLVED_EVENT = "kitty-puzzle-solved";
export const KITTY_PUZZLE_SKIPPED_EVENT = "kitty-puzzle-skipped";

/**
 * Dispatches a puzzle-solve / vault-open celebration event to the cursor.
 */
export function dispatchPuzzleSolved() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(KITTY_PUZZLE_SOLVED_EVENT));
  }
}

/**
 * Dispatches a puzzle-skipped event to trigger Kitty's quick shrug/tilt reaction.
 */
export function dispatchPuzzleSkipped() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(KITTY_PUZZLE_SKIPPED_EVENT));
  }
}

/**
 * Resolves the active cursor mode, and the element that gives it (the button, the row): Kitty's face goes on
 * that whole element. Strict priority:
 * 1. Disabled / Locked (Always wins, regardless of data-cursor)
 * 2. Text input
 * 3. Dragging
 * 4. Page-specific flavor (data-cursor attributes)
 * 5. Generic hover / pointer (buttons, links, clickables)
 * 6. Default
 */
export function resolveCursor(target: Element | null): { mode: CursorMode; area: Element | null } {
  if (!target) return { mode: "default", area: null };

  // 1. PRIORITY 1: Disabled or locked elements (ALWAYS wins, even with data-cursor)
  const disabled = target.closest<HTMLElement>(
    "button[disabled], input[disabled], select[disabled], textarea[disabled], [disabled], :disabled, [aria-disabled='true'], .cursor-not-allowed, [data-disabled='true'], [data-cursor='locked'], [data-cursor='disabled']"
  );
  if (disabled) {
    return { mode: "disabled", area: disabled };
  }

  // 2. PRIORITY 2: Text inputs and editable areas
  const textInput = target.closest<HTMLElement>(
    "input:not([type='checkbox']):not([type='radio']):not([type='button']):not([type='submit']):not([type='reset']):not([type='file']):not([type='range']):not([type='color']), textarea, [contenteditable='true'], [role='textbox'], [data-cursor='text']"
  );
  if (textInput) {
    return { mode: "text", area: textInput };
  }

  // 3. PRIORITY 3: Draggable elements
  const draggable = target.closest<HTMLElement>(
    "[data-cursor='grab'], [data-cursor='drag'], .cursor-grab, .cursor-grabbing, [draggable='true']"
  );
  if (draggable) {
    return { mode: "drag", area: draggable };
  }

  // 4. PRIORITY 4: Page-specific flavors / custom data-cursor tags
  const explicit = target.closest<HTMLElement>("[data-cursor]");
  if (explicit) {
    return { mode: explicitMode(explicit), area: explicit };
  }

  // 5. PRIORITY 5: Generic hover / pointer for interactive clickables
  const clickable = target.closest<HTMLElement>(
    "button, a[href], [role='button'], [role='link'], [role='menuitem'], [role='tab'], [role='checkbox'], [role='switch'], input[type='checkbox'], input[type='radio'], input[type='button'], input[type='submit'], summary, .cursor-pointer, .gb-menu-item"
  );
  if (clickable) {
    return { mode: "hover", area: clickable };
  }

  // 6. PRIORITY 6: Default
  return { mode: "default", area: null };
}

/** The mode that a `data-cursor` value names. */
function explicitMode(element: HTMLElement): CursorMode {
  const rawVal = element.getAttribute("data-cursor")?.toLowerCase().trim();
  if (!rawVal) return "hover";

  if (rawVal === "pointer" || rawVal === "hover" || rawVal === "button" || rawVal === "link") {
    return "hover";
  }
  if (rawVal === "puzzle") return "puzzle";
  if (rawVal === "music") return "music";
  if (rawVal === "polaroid") return "polaroid";
  if (rawVal === "peel") return "peel";
  if (rawVal === "zoom-out") return "zoom-out";
  if (rawVal === "loading" || rawVal === "busy") return "loading";
  if (rawVal === "hidden" || rawVal === "none") return "hidden";

  // Unknown data-cursor value: fallback to hover and log a warning in development
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      `[HelloKittyCursor] Unknown data-cursor value: "${rawVal}", falling back to "hover".`
    );
  }
  return "hover";
}

/**
 * All expressive face states for the Hello Kitty cursor.
 */
export const KITTY_EXPRESSIONS = [
  "default",
  "blink",
  "happy",
  "squeeze",
  "sleepy",
  "dizzy",
  "curious",
  "focused",
  "sad",
  "wink",
  "peel",
  "locked",
] as const;

export type KittyExpression = (typeof KITTY_EXPRESSIONS)[number];

/**
 * 7 Core animated frames with dedicated native assets.
 */
export const CORE_KITTY_EXPRESSIONS = [
  "default",
  "blink",
  "happy",
  "squeeze",
  "sleepy",
  "dizzy",
  "locked",
] as const;

export type CoreKittyExpression = (typeof CORE_KITTY_EXPRESSIONS)[number];

/**
 * Interactive native CSS cursor expressions.
 * Stationary frames (blink, sleepy) are excluded in native mode because Windows/Chromium
 * does not repaint the OS custom cursor while the pointer remains still.
 * The floating 'z z z' DOM effect provides the sleepy cue instead.
 * 
 * Hover-triggered expressions (hover, puzzle, music, polaroid, peel) work reliably
 * because hover transitions occur while the pointer is moving.
 */
export const NATIVE_KITTY_EXPRESSIONS = [
  "default",
  "squeeze",
  "happy",
  "locked",
  "dizzy",
  "hover",
  "puzzle",
  "music",
  "polaroid",
  "peel",
] as const;

export type NativeKittyExpression = (typeof NATIVE_KITTY_EXPRESSIONS)[number];

/**
 * Maps semantic expressions and cursor modes to one of the interactive native CSS cursor expressions.
 * Priority Order:
 * 1. Disabled / Locked elements (ALWAYS wins, even with press)
 * 2. Press action (squeeze)
 * 3. Release pop / puzzle solve (happy)
 * 4. Loading / warp spin (dizzy)
 * 5. Page / element flavor hover modes (puzzle, music, polaroid, peel, hover)
 * 6. Default
 */
export function toNativeKittyExpression(
  expr: KittyExpression,
  mode?: CursorMode
): NativeKittyExpression {
  // 1. Locked / disabled ALWAYS wins
  if (mode === "disabled" || expr === "locked") {
    return "locked";
  }

  // 2. Mousedown press squish
  if (expr === "squeeze") {
    return "squeeze";
  }

  // 3. Click pop / puzzle solve happy
  if (expr === "happy") {
    return "happy";
  }

  // 4. Warp / loading spin
  if (expr === "dizzy" || mode === "loading") {
    return "dizzy";
  }

  // 5. Target-specific hover flavor expressions
  if (mode === "puzzle") {
    return "puzzle";
  }
  if (mode === "music") {
    return "music";
  }
  if (mode === "polaroid") {
    return "polaroid";
  }
  if (mode === "peel" || expr === "peel") {
    return "peel";
  }
  if (mode === "hover") {
    return "hover";
  }

  return "default";
}

/**
 * All generated asset frames available in public/hampter/cursor/ (WebP + PNG fallbacks).
 * Includes the 7 core expressions plus kitty_peel.
 */
export const KITTY_ASSET_FRAMES = [
  "default",
  "blink",
  "happy",
  "squeeze",
  "sleepy",
  "dizzy",
  "peel",
  "locked",
] as const;

export type KittyAssetFrame = (typeof KITTY_ASSET_FRAMES)[number];

export interface ResolveExpressionOptions {
  mode: CursorMode;
  isPressed: boolean;
  isClickPopping?: boolean;
  isBlinking?: boolean;
  isIdleSleep?: boolean;
  isMusicPlaying?: boolean;
  isPuzzleSolved?: boolean;
  isWarping?: boolean;
}

/**
 * Resolves the expressive face frame for Kitty given pointer state,
 * mode, audio, and idle conditions.
 */
export function resolveKittyExpression({
  mode,
  isPressed,
  isClickPopping = false,
  isBlinking = false,
  isIdleSleep = false,
  isMusicPlaying = false,
  isPuzzleSolved = false,
  isWarping = false,
}: ResolveExpressionOptions): KittyExpression {
  // 1. High priority action states (Mousedown press > Click release pop > Puzzle solve)
  if (isPressed) {
    return "squeeze"; // "> <"
  }
  if (isClickPopping || isPuzzleSolved) {
    return "happy"; // "^ ^"
  }

  // 2. Disabled / Locked elements (hover-lock)
  if (mode === "disabled") {
    return "locked";
  }

  // 3. Music World actively playing vibes to the sway
  if (mode === "music" && isMusicPlaying) {
    return "happy"; // "^ ^"
  }

  // 4. Idle sleep (after 8s idle)
  if (isIdleSleep) {
    return "sleepy";
  }

  // 5. Loading / world transition warp spin
  if (mode === "loading" || isWarping) {
    return "dizzy"; // "@ @"
  }

  // 6. Blinking (only valid when eyes were otherwise open)
  if (isBlinking) {
    return "blink";
  }

  // 7. Flavor / page modes
  if (mode === "peel") {
    return "peel";
  }
  if (mode === "polaroid") {
    return "wink";
  }
  if (mode === "puzzle") {
    return "curious";
  }
  if (mode === "text") {
    return "focused";
  }

  // Hover uses default / curious eyes with blush & sparkle (NOT happy closed-eye)
  if (mode === "hover") {
    return "curious";
  }

  return "default";
}

/**
 * Dedicated frame availability mapping.
 */
export const DEDICATED_FRAME_MAP: Record<KittyExpression, KittyAssetFrame> = {
  default: "default",
  blink: "blink",
  happy: "happy",
  squeeze: "squeeze",
  sleepy: "sleepy",
  dizzy: "dizzy",
  peel: "peel",
  locked: "locked",
  curious: "default",
  focused: "default",
  sad: "locked",
  wink: "default",
};

/**
 * Maps semantic expressions to available asset frames.
 */
export function mapExpressionToCoreFrame(expr: KittyExpression): KittyAssetFrame {
  return DEDICATED_FRAME_MAP[expr] ?? "default";
}

/**
 * Returns WebP and PNG asset paths for a given expression.
 */
export function getExpressionAssetPaths(expr: KittyExpression): { webp: string; png: string } {
  const assetFrame = mapExpressionToCoreFrame(expr);
  return {
    webp: `/hampter/cursor/kitty_${assetFrame}.webp`,
    png: `/hampter/cursor/kitty_${assetFrame}.png`,
  };
}

/**
 * Determines whether switching between two expressions should be an instant
 * frame swap or an 80ms mood crossfade.
 * Instant swaps: blink, squeeze, wink.
 * Mood crossfades: default <-> sleepy, happy, dizzy.
 */
export function isInstantExpressionSwap(
  prev: KittyExpression,
  next: KittyExpression
): boolean {
  if (prev === next) return true;
  const instantTriggers = new Set<KittyExpression>(["blink", "squeeze", "wink"]);
  return instantTriggers.has(prev) || instantTriggers.has(next);
}

/**
 * Blink eligibility rule (Rule 5):
 * Blinking only occurs while eyes are open (default, curious, focused).
 * Never during happy, squeeze, sleepy, dizzy, or sad, and paused during press or drag.
 */
export function canBlink(
  expression: KittyExpression,
  isPressed: boolean,
  isDragging: boolean
): boolean {
  if (isPressed || isDragging) return false;
  return (
    expression === "default" ||
    expression === "curious" ||
    expression === "focused"
  );
}


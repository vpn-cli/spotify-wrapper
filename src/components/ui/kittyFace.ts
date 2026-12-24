import type { NativeKittyExpression } from "./cursorUtils";

/** The faces that globals.css has a pointer for, next to the normal one. */
const FACES_IN_USE = ["squeeze", "happy", "locked", "hover", "music"] as const;

let marked: { element: Element; attribute: string; face: string } | null = null;

/**
 * Gives the pointer a face, on the one element under it. `area` is the button or row that the pointer is in:
 * everything in it gets the face, so the pointer does not blink between its parts. Without an area only
 * `target` gets it. The normal face needs no mark: globals.css gives it to every element.
 */
export function showKittyFace(face: NativeKittyExpression, area: Element | null, target: Element | null): void {
  const element = face === "default" ? null : area ?? target;
  const attribute = area ? "data-kitty-area" : "data-kitty-face";
  if (marked && (marked.element !== element || marked.attribute !== attribute)) {
    marked.element.removeAttribute(marked.attribute);
    marked = null;
  }
  if (!element || marked?.face === face) return;
  element.setAttribute(attribute, face);
  marked = { element, attribute, face };
}

const loaded: HTMLImageElement[] = [];

/** Loads the faces before the first hover and press. Without it, the first time shows the normal arrow. */
export function preloadKittyFaces(): void {
  if (loaded.length > 0) return;
  const size = window.devicePixelRatio > 1 ? 64 : 32;
  for (const face of FACES_IN_USE) {
    const image = new Image();
    image.src = `/hampter/cursor/kitty_${face}_${size}.png`;
    loaded.push(image); // kept, so the browser keeps the picture too
  }
}

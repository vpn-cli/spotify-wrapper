import { vi } from "vitest";

export interface Played {
  el: Element;
  id: string;
  frames: Keyframe[];
  finish: () => void;
}

/** jsdom has no animations. This records the ones that the code starts; the test ends them itself. */
export function fakeAnimations(): { played: Played[]; restore: () => void } {
  const played: Played[] = [];
  const proto = Element.prototype as unknown as { animate?: unknown; getAnimations?: unknown };
  const before = { animate: proto.animate, getAnimations: proto.getAnimations };
  const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");
  proto.animate = vi.fn(function (this: Element, frames: Keyframe[], timing: { id: string }) {
    let finish!: () => void;
    const finished = new Promise<void>((done) => (finish = done));
    played.push({ el: this, id: timing.id, frames, finish });
    return { id: timing.id, finished, cancel: vi.fn() };
  });
  proto.getAnimations = () => [];
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement;
    },
  });
  return {
    played,
    restore: () => {
      Object.assign(proto, before);
      if (offsetParent) Object.defineProperty(HTMLElement.prototype, "offsetParent", offsetParent);
    },
  };
}

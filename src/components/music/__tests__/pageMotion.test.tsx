import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { morphStore } from "@/lib/motion/morphStore";
import { stagger } from "@/lib/motion/presets";
import { Arrive, arriveItem, peelOff, Swap, useArrival, useGlide, useKept, useReplay } from "../pageMotion";

describe("arriving on a page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    morphStore.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    morphStore.clear();
  });

  it("starts when the content is ready, ends when it rests, and never starts again", () => {
    const { result, rerender } = renderHook(({ ready }) => useArrival(ready), { initialProps: { ready: false } });
    expect(result.current).toBe(false);
    rerender({ ready: true });
    expect(result.current).toBe(true);
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current).toBe(false);
    // A refresh of the data.
    rerender({ ready: false });
    rerender({ ready: true });
    expect(result.current).toBe(false);
  });

  it("does not play when Back shows the page again, but plays on the detail page that opens", () => {
    morphStore.setActive("playlist:p1:home-continue:0", "playlist", "p1");
    expect(renderHook(() => useArrival(true)).result.current).toBe(false);
    expect(renderHook(() => useArrival(true, "p1")).result.current).toBe(true);
  });

  it("gives at most 8 items a turn", () => {
    expect(arriveItem(true, stagger.maxItems - 1, "row")).toEqual({ className: "mw-stagger-item row", style: { "--i": 7 } });
    expect(arriveItem(true, stagger.maxItems, "row")).toEqual({ className: "row" });
    expect(arriveItem(false, 0)).toEqual({ className: undefined });
  });

  it("keeps the placeholder over the rows until they rest, out of the reading order", () => {
    const view = (ready: boolean) => (
      <Arrive ready={ready} skeleton={<p>Loading songs</p>}>
        <p>Song</p>
      </Arrive>
    );
    const { rerender } = render(view(false));
    expect(screen.queryByText("Song")).toBeNull();
    rerender(view(true));
    expect(screen.getByText("Song")).toBeTruthy();
    expect(screen.getByText("Loading songs").closest(".pg-wait-out")?.getAttribute("aria-hidden")).toBe("true");
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryByText("Loading songs")).toBeNull();
    expect(screen.getByText("Song").closest(".pg-list")?.hasAttribute("data-arriving")).toBe(false);
  });
});

describe("content that changes with a choice", () => {
  it("useReplay is empty at first, and then takes turns", () => {
    const { result, rerender } = renderHook(({ value }) => useReplay(value), { initialProps: { value: "one" } });
    expect(result.current).toBe("");
    rerender({ value: "two" });
    expect(result.current).toBe("a");
    rerender({ value: "two" });
    expect(result.current).toBe("a");
    rerender({ value: "three" });
    expect(result.current).toBe("b");
  });

  it("comes in from the side of the new choice, and only after a change", () => {
    const view = (at: number, isBusy = false) => <Swap at={at} isBusy={isBusy} data-testid="swap">songs</Swap>;
    const { rerender } = render(view(0));
    const swap = screen.getByTestId("swap");
    expect(swap.hasAttribute("data-swap")).toBe(false);
    rerender(view(0, true));
    expect(swap.hasAttribute("data-busy")).toBe(true);
    expect(swap.hasAttribute("data-swap")).toBe(false);
    rerender(view(2));
    expect(swap.dataset.swap).toBe("a");
    expect(swap.style.getPropertyValue("--pg-dx")).toBe("14px");
    rerender(view(1));
    expect(swap.dataset.swap).toBe("b");
    expect(swap.style.getPropertyValue("--pg-dx")).toBe("-14px");
  });

  it("keeps the old content while the new choice loads", () => {
    const { result, rerender } = renderHook(({ data, range }) => useKept(data, range), {
      initialProps: { data: undefined as string[] | undefined, range: "4 weeks" },
    });
    expect(result.current.value).toBeUndefined();
    rerender({ data: ["a"], range: "4 weeks" });
    expect(result.current).toEqual({ value: ["a"], choice: "4 weeks", isOld: false });
    rerender({ data: undefined, range: "All time" });
    expect(result.current).toEqual({ value: ["a"], choice: "4 weeks", isOld: true });
    rerender({ data: ["b"], range: "All time" });
    expect(result.current).toEqual({ value: ["b"], choice: "All time", isOld: false });
  });
});

describe("peelOff", () => {
  const makeCard = () => {
    const box = document.createElement("div");
    const card = document.createElement("div");
    card.innerHTML = '<button id="x" data-testid="memory">Play</button>';
    box.append(card);
    document.body.append(box);
    Object.defineProperty(card, "offsetParent", { value: box });
    return { box, card };
  };
  afterEach(() => {
    document.body.innerHTML = "";
    delete (Element.prototype as Partial<Element>).animate;
  });

  it("does nothing where the browser cannot animate", () => {
    const { box, card } = makeCard();
    peelOff(card);
    expect(box.children).toHaveLength(1);
  });

  it("plays the exit on a copy that takes no input, and then takes the copy away", async () => {
    let finish: () => void = () => {};
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise<void>((done) => (finish = done)) })) as never;
    const { box, card } = makeCard();
    peelOff(card);
    const copy = box.children[1] as HTMLElement;
    expect(copy.getAttribute("aria-hidden")).toBe("true");
    expect(copy.inert).toBe(true);
    expect(copy.querySelector("[id], [data-testid]")).toBeNull();
    finish();
    await vi.waitFor(() => expect(box.children).toHaveLength(1));
  });
});

describe("pages.css", () => {
  const css = readFileSync(path.join(__dirname, "..", "pages.css"), "utf8");
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

  it("animates only transform, opacity and colour, never the size or the place in the page", () => {
    const transitions = [...withoutComments.matchAll(/transition:\s*([^;]+);/g)].flatMap((m) =>
      m[1].split(/,(?![^(]*\))/).map((part) => part.trim().split(/\s+/)[0])
    );
    expect(transitions.length).toBeGreaterThan(5);
    const allowed = new Set(["none", "opacity", "transform", "translate", "scale", "rotate", "visibility", "color", "background-color"]);
    expect(transitions.filter((name) => !allowed.has(name))).toEqual([]);
  });

  it("stops every keyframe animation under reduced motion, or makes it a short fade", () => {
    const reduced = withoutComments.slice(withoutComments.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    for (const name of ["pg-pop-a", "pg-pop-b", "pg-turn-a", "pg-turn-b", "pg-shake-a", "pg-shake-b", "pg-return", "pg-swap", "pg-rise-a", "pg-rise-b", "pg-message", "pg-step", "pg-land"]) {
      expect(reduced, name).toContain(`.${name}`);
    }
  });
});

describe("cards that glide to a new place", () => {
  const animate = vi.fn();
  const heights: Record<string, number> = {};
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop")!;

  beforeEach(() => {
    animate.mockReset();
    Object.assign(heights, { a: 100, b: 100, c: 100 });
    HTMLElement.prototype.animate = animate as never;
    Object.defineProperty(HTMLElement.prototype, "offsetTop", {
      configurable: true,
      get(this: HTMLElement) {
        let top = 0;
        for (let el = this.previousElementSibling; el; el = el.previousElementSibling) top += heights[el.textContent!] ?? 0;
        return top;
      },
    });
  });
  afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetTop", original);
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
  });

  function Cards({ ids }: { ids: string[] }) {
    const ref = React.useRef<HTMLDivElement>(null);
    useGlide(ref, ids.join());
    return <div ref={ref}>{ids.map((id) => <p key={id}>{id}</p>)}</div>;
  }

  it("start from where they stood, also after a card above got taller", () => {
    const { rerender } = render(<Cards ids={["a", "b", "c"]} />);
    heights.a = 160;
    rerender(<Cards ids={["a", "b", "c"]} />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Cards ids={["a", "c"]} />);
    // c stood at 260 (160 + 100) and goes to 160.
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0][0]).toEqual({ transform: "translate(0px, 100px)" });
  });
});

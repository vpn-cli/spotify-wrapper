import React, { useRef } from "react";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rowKeys, useListMotion } from "../listMotion";
import { fakeAnimations } from "./fakeAnimations";

const ROW = 40;
const items = ["a", "b", "c", "d"].map((name) => ({ name }));
const [a, b, c, d] = items;

function List({ rows, place = 0, search, tab }: { rows: { name: string }[]; place?: number; search?: string; tab?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const keys = rowKeys(rows);
  useListMotion(ref, keys, place, search);
  return (
    <div ref={ref} key={tab}>
      {rows.map((row, i) => (
        <button key={keys[i]}>{row.name}</button>
      ))}
    </div>
  );
}

describe("useListMotion", () => {
  let fake: ReturnType<typeof fakeAnimations>;

  beforeEach(() => {
    fake = fakeAnimations();
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return Array.from(this.parentElement?.children ?? []).indexOf(this) * ROW;
    });
  });
  afterEach(() => {
    fake.restore();
    vi.restoreAllMocks();
  });

  const moves = () => fake.played.map((p) => `${p.el.textContent}${"ghost" in (p.el as HTMLElement).dataset ? "*" : ""} ${p.frames[0].transform} > ${p.frames[1].transform}`);

  it("does not move on the first show, or when the list stays the same", () => {
    const { rerender } = render(<List rows={[a, b, c]} />);
    rerender(<List rows={[a, b, c]} />);
    rerender(<List rows={[...[a, b, c]]} />);
    expect(moves()).toEqual([]);
  });

  it("a removed song slides out and the songs under it close the gap", () => {
    const { rerender, container } = render(<List rows={[a, b, c]} />);
    rerender(<List rows={[a, c]} />);
    expect(moves()).toEqual(["c translateY(40px) > none", "b* none > translateX(28px)"]);
    expect(container.querySelector("[data-ghost]")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("a played song leaves at the top", () => {
    const { rerender } = render(<List rows={[a, b, c]} place={0} />);
    rerender(<List rows={[b, c]} place={1} />);
    expect(moves()).toEqual(["b translateY(40px) > none", "c translateY(40px) > none", "a* none > translateY(-28px)"]);
  });

  it("a new song rises in", () => {
    const { rerender } = render(<List rows={[a, b]} />);
    rerender(<List rows={[a, b, d]} />);
    expect(moves()).toEqual(["d translateY(10px) scale(0.97) > none"]);
  });

  it("two songs that change places pass each other, and the pressed button keeps the focus", () => {
    const { rerender, getByText } = render(<List rows={[a, b, c]} />);
    getByText("b").focus();
    rerender(<List rows={[b, a, c]} />);
    expect(moves()).toEqual(["b translateY(40px) > none", "a translateY(-40px) > none"]);
    expect(document.activeElement?.textContent).toBe("b");
  });

  it("songs that a drag put in their places already do not move again", () => {
    const { rerender, container } = render(<List rows={[a, b, c]} />);
    const list = container.firstElementChild as HTMLElement;
    list.dataset.settled = "";
    rerender(<List rows={[b, c, a]} />);
    expect(moves()).toEqual([]);
    delete list.dataset.settled;
    rerender(<List rows={[b, c]} />);
    expect(moves()).toEqual(["a* none > translateX(28px)"]);
  });

  it("a whole new list just shows", () => {
    const { rerender } = render(<List rows={[a, b]} />);
    rerender(<List rows={[c, d]} />);
    expect(moves()).toEqual([]);
  });

  it("the first change after a visit to the other tab moves too", () => {
    const { rerender } = render(<List rows={[a, b, c]} tab="1" />);
    rerender(<List rows={[a, b, c]} tab="2" />);
    expect(moves()).toEqual([]);
    rerender(<List rows={[a, c]} tab="2" />);
    expect(moves()).toEqual(["c translateY(40px) > none", "b* none > translateX(28px)"]);
  });

  it("a search just shows its songs, and a song removed from them slides out", () => {
    const { rerender } = render(<List rows={[a, b, c]} search="" />);
    rerender(<List rows={[a, b, c]} search="x" />);
    rerender(<List rows={[a, b]} search="xy" />);
    expect(moves()).toEqual([]);
    rerender(<List rows={[a]} search="xy" />);
    expect(moves()).toEqual(["b* none > translateX(28px)"]);
  });

  it("the same song twice gives two keys", () => {
    expect(new Set(rowKeys([a, a, b])).size).toBe(3);
  });

  it("reduced motion: nothing moves and no copy stays", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduce") }) as MediaQueryList);
    const { rerender, container } = render(<List rows={[a, b, c]} />);
    rerender(<List rows={[c, a]} />);
    expect(moves()).toEqual([]);
    expect(container.querySelector("[data-ghost]")).toBeNull();
  });
});

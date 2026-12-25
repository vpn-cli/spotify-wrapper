import React, { useRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { placeFor, useRowDrag } from "../useRowDrag";
import { fakeAnimations } from "./fakeAnimations";

const ROW = 60;
const HOLD = 400;

interface ListProps {
  names: string[];
  onMove: (from: number, to: number) => void;
  onPlay?: (name: string) => void;
  onRemove?: () => void;
  enabled?: boolean;
}

function List({ names, onMove, onPlay, onRemove, enabled = true }: ListProps) {
  const ref = useRef<HTMLDivElement>(null);
  useRowDrag(ref, { enabled, itemsKey: names.join(" "), onMove });
  return (
    <div className="custom-scrollbar">
      <div ref={ref} data-testid="list">
        {names.map((name) => (
          <div key={name} className="mw-row" data-testid={name} onClick={() => onPlay?.(name)}>
            <button className="mw-row-main">{name}</button>
            <button aria-label={`Remove ${name}`} onClick={onRemove} />
          </div>
        ))}
      </div>
    </div>
  );
}

describe("placeFor", () => {
  const rows = [0, 1, 2, 3].map((i) => ({ top: i * ROW, height: ROW }));

  it("gives the nearest place", () => {
    expect(placeFor(30, 0, rows)).toBe(0);
    expect(placeFor(95, 0, rows)).toBe(1);
    expect(placeFor(170, 0, rows)).toBe(2);
    expect(placeFor(30, 3, rows)).toBe(0);
  });

  it("does not jump to and fro on the line between two places", () => {
    expect(placeFor(62, 0, rows)).toBe(0);
    expect(placeFor(58, 1, rows)).toBe(1);
  });

  it("stays in the list, however far the row goes", () => {
    expect(placeFor(9000, 1, rows)).toBe(3);
    expect(placeFor(-9000, 1, rows)).toBe(0);
  });
});

describe("useRowDrag", () => {
  let fake: ReturnType<typeof fakeAnimations>;
  const names = ["a", "b", "c", "d"];

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeAnimations();
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return Array.from(this.parentElement?.children ?? []).indexOf(this) * ROW;
    });
  });
  afterEach(() => {
    fake.restore();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const row = (name: string) => screen.getByTestId(name);
  const at = (y: number, x = 100) => ({ touches: [{ clientX: x, clientY: y }] });
  const press = (name: string, y: number) => fireEvent.touchStart(screen.getByText(name), at(y));
  const move = (name: string, y: number, x?: number) => fireEvent.touchMove(screen.getByText(name), at(y, x));
  const lift = (name: string) => fireEvent.touchEnd(screen.getByText(name), { touches: [] });
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  /** The row falls into its place. The test ends that animation itself. */
  const land = () => act(async () => fake.played.at(-1)?.finish());
  const isLifted = () => document.querySelector("[data-lifted]") !== null;
  const expectNoTrace = () => {
    expect(document.querySelector("[data-lifted], [data-row-drag], [data-row-drop], [data-settled], .mw-drop-slot")).toBeNull();
    for (const el of document.querySelectorAll<HTMLElement>(".mw-row")) expect([el.style.transform, el.style.translate]).toEqual(["", ""]);
  };

  it("a held row follows the finger, the others make room, and the drop reports one move", async () => {
    const onMove = vi.fn();
    render(<List names={names} onMove={onMove} />);
    press("a", 30);
    expect(isLifted()).toBe(false);
    wait(HOLD);
    expect(row("a").dataset.lifted).toBe("");

    move("a", 155);
    expect(row("a").style.translate).toBe("0 125px");
    expect(["b", "c", "d"].map((name) => row(name).style.transform)).toEqual(["translate3d(0, -60px, 0)", "translate3d(0, -60px, 0)", ""]);
    expect(document.querySelector<HTMLElement>(".mw-drop-slot")?.style.transform).toBe("translate3d(0, 120px, 0)");
    expect(onMove).not.toHaveBeenCalled();

    lift("a");
    await land();
    expect(onMove.mock.calls).toEqual([[0, 2]]);
    expectNoTrace();
  });

  it("a finger that moves before the hold scrolls: no row is lifted", () => {
    render(<List names={names} onMove={vi.fn()} />);
    press("b", 90);
    move("b", 70);
    wait(HOLD);
    expect(isLifted()).toBe(false);
  });

  it("a finger that pulls the sheet lifts no row, though the sheet stops its moves on the way", () => {
    const stop = (e: Event) => e.stopPropagation();
    document.addEventListener("touchmove", stop, true);
    render(<List names={names} onMove={vi.fn()} />);
    press("a", 30);
    move("a", 60);
    wait(HOLD);
    expect(isLifted()).toBe(false);
    document.removeEventListener("touchmove", stop, true);
  });

  it("the sheet hears nothing of the finger that holds a row, also after the drag has ended", () => {
    const heard = vi.fn();
    document.addEventListener("touchmove", heard, true);
    const { rerender } = render(<List names={names} onMove={vi.fn()} />);
    press("c", 150);
    wait(HOLD);
    move("c", 170);
    rerender(<List names={["b", "c", "d"]} onMove={vi.fn()} />);
    move("c", 200);
    expect(heard).not.toHaveBeenCalled();
    lift("c");
    press("c", 90);
    move("c", 120);
    expect(heard).toHaveBeenCalledTimes(1);
    document.removeEventListener("touchmove", heard, true);
  });

  it("the queue goes on under the finger: the drag ends and moves nothing", () => {
    const onMove = vi.fn();
    const { rerender } = render(<List names={names} onMove={onMove} />);
    press("c", 150);
    wait(HOLD);
    move("c", 40);
    rerender(<List names={["b", "c", "d"]} onMove={onMove} />);
    expectNoTrace();
    lift("c");
    expect(onMove).not.toHaveBeenCalled();
  });

  it("Escape and a second finger put the row back", async () => {
    const onMove = vi.fn();
    render(<List names={names} onMove={onMove} />);
    press("a", 30);
    wait(HOLD);
    move("a", 155);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await land();
    expectNoTrace();
    lift("a");

    press("a", 30);
    wait(HOLD);
    move("a", 155);
    fireEvent.touchStart(screen.getByText("a"), { touches: [...at(155).touches, { clientX: 10, clientY: 10 }] });
    await land();
    expectNoTrace();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("the click of a drag plays nothing, and the next tap plays", async () => {
    const onPlay = vi.fn();
    render(<List names={names} onMove={vi.fn()} onPlay={onPlay} />);
    press("a", 30);
    wait(HOLD);
    lift("a");
    fireEvent.click(screen.getByText("a"));
    await land();
    expect(onPlay).not.toHaveBeenCalled();
    press("b", 90);
    lift("b");
    fireEvent.click(screen.getByText("b"));
    expect(onPlay).toHaveBeenCalledWith("b");
  });

  it("a hold on a button of the row lifts nothing, and the button does its own job", () => {
    const onRemove = vi.fn();
    render(<List names={names} onMove={vi.fn()} onRemove={onRemove} />);
    const button = screen.getByLabelText("Remove b");
    fireEvent.touchStart(button, at(90));
    wait(HOLD);
    expect(isLifted()).toBe(false);
    fireEvent.click(button);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("Alt with Up or Down moves the row that has the focus, not past the ends", () => {
    const onMove = vi.fn();
    render(<List names={names} onMove={onMove} />);
    fireEvent.keyDown(screen.getByText("b"), { key: "ArrowDown", altKey: true });
    fireEvent.keyDown(screen.getByText("b"), { key: "ArrowUp", altKey: true });
    fireEvent.keyDown(screen.getByText("a"), { key: "ArrowUp", altKey: true });
    fireEvent.keyDown(screen.getByText("b"), { key: "ArrowUp" });
    expect(onMove.mock.calls).toEqual([
      [1, 2],
      [1, 0],
    ]);
  });

  it("with reduced motion the row is down at once", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: /reduce/.test(query), media: query }) as MediaQueryList);
    const onMove = vi.fn();
    render(<List names={names} onMove={onMove} />);
    press("a", 30);
    wait(HOLD);
    move("a", 95);
    lift("a");
    expect(onMove.mock.calls).toEqual([[0, 1]]);
    expect(fake.played).toEqual([]);
    expectNoTrace();
  });

  it("switched off, it leaves the touch and the browser's own drag alone", () => {
    const { rerender } = render(<List names={names} onMove={vi.fn()} />);
    rerender(<List names={names} onMove={vi.fn()} enabled={false} />);
    press("a", 30);
    wait(HOLD);
    expect(isLifted()).toBe(false);
    expect(fireEvent.dragStart(row("a"))).toBe(true);
  });
});

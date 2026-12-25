import React, { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Shelf } from "../Shelf";

function Row() {
  const ref = useRef<HTMLDivElement>(null);
  return <Shelf scrollRef={ref} className="row">{[1, 2, 3].map((n) => <button key={n}>Card {n}</button>)}</Shelf>;
}

/** jsdom has no layout: the row is 400px wide with 1000px of cards. */
function layOut(row: Element) {
  Object.defineProperties(row, { clientWidth: { value: 400 }, scrollWidth: { value: 1000 } });
  fireEvent.scroll(row);
}

describe("Shelf arrows", () => {
  it("show only where there is more to see", () => {
    const { container } = render(<Row />);
    const row = container.querySelector(".row")!;
    const left = screen.getByTestId("shelf-arrow-left");
    const right = screen.getByTestId("shelf-arrow-right");
    expect(right.dataset.on).toBe("false");
    layOut(row);
    expect([left.dataset.on, right.dataset.on]).toEqual(["false", "true"]);
    row.scrollLeft = 600;
    fireEvent.scroll(row);
    expect([left.dataset.on, right.dataset.on]).toEqual(["true", "false"]);
  });

  it("go one view further, and stay out of the reading and tab order", () => {
    const { container } = render(<Row />);
    const row = container.querySelector(".row")!;
    layOut(row);
    row.scrollBy = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    fireEvent.click(screen.getByTestId("shelf-arrow-right"));
    expect(row.scrollBy).toHaveBeenCalledWith({ left: 240, behavior: "smooth" });
    vi.unstubAllGlobals();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Card 1", "Card 2", "Card 3"]);
    expect(screen.getByTestId("shelf-arrow-right").tabIndex).toBe(-1);
  });
});

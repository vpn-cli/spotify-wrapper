import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CountPop } from "../CountPop";

describe("CountPop: a tab count pops when it changes (task 6 state change)", () => {
  const num = (c: HTMLElement) => c.querySelector('[data-testid="count-pop"]') as HTMLElement;

  it("does not pop on first show, or on a re-render with the same number", () => {
    const { container, rerender } = render(<CountPop value={4} />);
    expect(num(container).textContent).toBe("(4)");
    expect(num(container).classList.contains("mw-count-pop")).toBe(false);
    rerender(<CountPop value={4} />);
    expect(num(container).classList.contains("mw-count-pop")).toBe(false);
  });

  it("pops on each change, as a new element so the animation plays again", () => {
    const { container, rerender } = render(<CountPop value={4} />);
    rerender(<CountPop value={5} />);
    const first = num(container);
    expect(first.textContent).toBe("(5)");
    expect(first.classList.contains("mw-count-pop")).toBe(true);
    rerender(<CountPop value={4} />);
    expect(num(container)).not.toBe(first);
    expect(num(container).classList.contains("mw-count-pop")).toBe(true);
  });

  it("globals.css stops the pop under reduced motion", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "..", "app", "globals.css"), "utf8");
    const rule = css.search(/\.mw-count-pop[^{]*\{\s*animation:\s*none\s*!important;/);
    expect(rule, "a reduced reset for .mw-count-pop").toBeGreaterThan(-1);
    const open = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", rule);
    let depth = 0;
    for (const ch of css.slice(open, rule)) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    expect(open > -1 && depth > 0, "inside a reduced-motion block").toBe(true);
  });
});

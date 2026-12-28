// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The tab slide moves the new tab in from 8px to the side. Coming from the right, it sticks out past
// the column for 200ms. With only overflow-y set, overflow-x computes to auto, so a sideways swipe in
// that time scrolls the page by up to 8px. On phones the column must not scroll sideways at all.
const source = readFileSync(path.resolve(__dirname, "../SpotifyPlayerUI.tsx"), "utf8");

function columnClasses(): string[] {
  const match = source.match(/className="(mw-content-column [^"]*)"/);
  expect(match, "the .mw-content-column class string").not.toBeNull();
  return match![1].split(/\s+/);
}

describe("the content column", () => {
  it("can't scroll sideways on phones, so the tab slide can't move the page", () => {
    expect(columnClasses()).toContain("max-lg:overflow-x-hidden");
  });

  it("keeps its desktop overflow as it was (rule 3)", () => {
    const classes = columnClasses();
    expect(classes).toContain("overflow-y-auto");
    expect(classes.filter((c) => /^(lg:|xl:|2xl:)?overflow-x-/.test(c))).toEqual([]);
  });
});

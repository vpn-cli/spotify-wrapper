// @vitest-environment node
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// These PNGs load with the first page on a phone (Lighthouse, 21 Dec): 943 KB in all, more than the
// app's JavaScript. Vipin approved palette PNGs at the same pixel sizes (mean error about 1/255), 340 KB.
const pub = path.resolve(__dirname, "../../../public");
const kb = (rel: string) => statSync(path.join(pub, rel)).size / 1024;
const pngs = (dir: string) =>
  readdirSync(path.join(pub, dir))
    .filter((f) => f.endsWith(".png"))
    .map((f) => `${dir}/${f}`);

describe("first-load images stay small", () => {
  it.each(pngs("icons/nav"))("%s is at most 15 KB", (rel) => {
    expect(kb(rel)).toBeLessThanOrEqual(15);
  });

  it.each(pngs("stickers/snoopy-v1"))("%s is at most 15 KB", (rel) => {
    expect(kb(rel)).toBeLessThanOrEqual(15);
  });

  it("the header logo is at most 30 KB", () => {
    expect(kb("images/hello-kitty-header.png")).toBeLessThanOrEqual(30);
  });

  it("the Hello Kitty pin is at most 50 KB", () => {
    expect(kb("hampter/hello_kitty_pin.png")).toBeLessThanOrEqual(50);
  });
});

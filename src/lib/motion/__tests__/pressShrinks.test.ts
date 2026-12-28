// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PR-40: a press shrink (Tailwind `active:scale-*`) sets the CSS `scale` property. It eases only
 * when the element's transition list covers `scale`; otherwise the button jumps to its pressed size.
 * Tailwind 4's `transition`, `transition-all` and `transition-transform` cover it; an arbitrary
 * list (`transition-[...]`) must name `scale`, and `transition-colors` or no transition does not.
 */
const SRC = join(__dirname, "..", "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "__tests__") out.push(...sourceFiles(path));
    } else if (/\.tsx?$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}

/** The class text around a match: its whole `className=` attribute, or else its string literal. */
function classTextAround(src: string, index: number): string {
  const attr = src.lastIndexOf("className=", index);
  if (attr !== -1) {
    const open = src[attr + 10];
    let end = -1;
    if (open === '"' || open === "'") {
      end = src.indexOf(open, attr + 11) + 1;
    } else if (open === "{") {
      let depth = 0;
      for (let i = attr + 10; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && --depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end > index) return src.slice(attr, end);
  }
  let start = index;
  while (start > 0 && !`"'\``.includes(src[start - 1])) start--;
  const quote = src[start - 1];
  const end = src.indexOf(quote, index);
  return src.slice(start, end === -1 ? undefined : end);
}

function coversScale(classText: string): boolean {
  const transitions = classText.match(/(?<![\w[:-])transition(?:-\[[^\]]*\]|-[a-z]+)?(?![\w-])/g) ?? [];
  return transitions.some(
    (t) => t === "transition" || t === "transition-all" || t === "transition-transform" || (t.startsWith("transition-[") && /\bscale\b/.test(t))
  );
}

describe("PR-40 press shrinks", () => {
  it("every active:scale-* has a transition that covers scale, so the shrink eases", () => {
    const jumps: string[] = [];
    let count = 0;
    for (const file of sourceFiles(SRC)) {
      const src = readFileSync(file, "utf8");
      let i = -1;
      while ((i = src.indexOf("active:scale-", i + 1)) !== -1) {
        if (src.slice(i - 14, i) === "motion-reduce:") continue; // the reduced-motion reset, not a shrink
        count++;
        if (!coversScale(classTextAround(src, i))) {
          jumps.push(`${relative(SRC, file)}:${src.slice(0, i).split("\n").length}`);
        }
      }
    }
    expect(count, "press shrinks found").toBeGreaterThan(40);
    expect(jumps, "press shrinks that jump instead of easing").toEqual([]);
  });

  // Rule 13: a change between `scale: none` and a scale makes Chromium lay out again (the element
  // becomes a containing block), twice per tap. The A/B of 21 Dec 2026 showed trace c going from 10 to
  // 20 layouts from the bottom-bar press alone. Phone press-ins rest at scale 1, so a tap changes only the value.
  it("the phone press-ins rest at scale 1, so a tap adds no layout", () => {
    const flips: string[] = [];
    for (const name of ["components/music/layout/MobileBottomNav.tsx", "components/music/MobileDetailHeader.tsx"]) {
      const src = readFileSync(join(SRC, ...name.split("/")), "utf8");
      let i = -1;
      while ((i = src.indexOf("active:scale-", i + 1)) !== -1) {
        if (src.slice(i - 14, i) === "motion-reduce:") continue;
        if (!/(?<![\w:[-])scale-100(?![\w-])/.test(classTextAround(src, i))) {
          flips.push(`${name}:${src.slice(0, i).split("\n").length}`);
        }
      }
    }
    expect(flips, "press-ins that rest at scale none").toEqual([]);
    const css = readFileSync(join(SRC, "app", "globals.css"), "utf8");
    expect(css, "the phone row rests at scale 1").toMatch(/\.mw-row\s*\{\s*scale:\s*1;/);
  });

  it("globals.css stops every press shrink under reduced motion", () => {
    const css = readFileSync(join(SRC, "app", "globals.css"), "utf8");
    const rule = css.search(/\[class\*="active:scale-"\]:active\s*\{\s*scale:\s*none\s*!important;/);
    expect(rule, "the reduced-motion press rule exists").toBeGreaterThan(-1);
    // It must sit inside a reduced-motion block: after the block opens and before it closes.
    const open = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", rule);
    expect(open, "inside @media (prefers-reduced-motion: reduce)").toBeGreaterThan(-1);
    let depth = 0;
    for (const ch of css.slice(open, rule)) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    expect(depth, "the reduced-motion block is still open at the rule").toBeGreaterThan(0);
  });
});

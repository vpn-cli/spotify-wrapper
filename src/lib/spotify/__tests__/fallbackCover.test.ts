// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FALLBACK_COVER_URL } from "../images";

// The fallback cover shows when a song or playlist has no art, or its art fails to load (Home hero,
// Now Playing, the vinyl, Lyrics). It was /soundscape_ref/finalui.png: 2,087 KB, so a phone on
// cellular paid 2 MB for a placeholder. Lighthouse listed it first under image delivery.
const root = path.resolve(__dirname, "../../../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "__tests__" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

describe("the fallback cover", () => {
  it("is a file in public/ under 300 KB", () => {
    expect(FALLBACK_COVER_URL.startsWith("/")).toBe(true);
    const file = path.join(root, "public", FALLBACK_COVER_URL);
    expect(statSync(file).size).toBeLessThan(300 * 1024);
  });

  it("is the only fallback the app's components use (mock fixtures keep their own covers)", () => {
    const offenders = sourceFiles(path.join(root, "src/components")).filter((f) =>
      readFileSync(f, "utf8").includes("/soundscape_ref/finalui.png"),
    );
    expect(offenders.map((f) => path.relative(root, f))).toEqual([]);
  });
});

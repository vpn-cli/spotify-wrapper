// @vitest-environment node
import { describe, it, expect } from "vitest";
import { formatAgo } from "../relativeTime";

describe("formatAgo: the time in a song row's line 2 (\"Artist · 3:08 · 2h ago\")", () => {
  const now = Date.UTC(2026, 11, 19, 12);
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const MIN = 60_000;
  const DAY = 24 * 60 * MIN;

  it("keeps the short units for recent plays", () => {
    expect(formatAgo(ago(20_000), now)).toBe("Just now");
    expect(formatAgo(ago(5 * MIN), now)).toBe("5m ago");
    expect(formatAgo(ago(3 * 60 * MIN), now)).toBe("3h ago");
    expect(formatAgo(ago(4 * DAY), now)).toBe("4d ago");
    expect(formatAgo(ago(6 * DAY), now)).toBe("6d ago");
  });

  it("uses weeks, months and years instead of hundreds of days", () => {
    expect(formatAgo(ago(7 * DAY), now)).toBe("1w ago");
    expect(formatAgo(ago(29 * DAY), now)).toBe("4w ago");
    expect(formatAgo(ago(30 * DAY), now)).toBe("1mo ago");
    expect(formatAgo(ago(364 * DAY), now)).toBe("11mo ago");
    expect(formatAgo(ago(365 * DAY), now)).toBe("1y ago");
    expect(formatAgo(ago(1131 * DAY), now)).toBe("3y ago");
  });

  it("shows nothing for a missing or bad date, and Just now for a date ahead of the clock", () => {
    expect(formatAgo(undefined, now)).toBe("");
    expect(formatAgo(null, now)).toBe("");
    expect(formatAgo("not a date", now)).toBe("");
    expect(formatAgo(new Date(now + 5 * MIN).toISOString(), now)).toBe("Just now");
  });
});

/**
 * The time in a song row's line 2: "Just now", "5m ago", "3h ago", "4d ago", "2w ago", "5mo ago",
 * "3y ago". Empty for a missing or bad date; a date ahead of the clock reads "Just now".
 */
export function formatAgo(iso?: string | null, now: number = Date.now()): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.floor((now - then) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.max(1, Math.floor(days / 30.44))}mo ago`;
  return `${Math.max(1, Math.floor(days / 365.25))}y ago`;
}

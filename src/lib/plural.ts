/**
 * Formats a count with its singular or plural noun, using locale grouping for thousands.
 * Examples:
 * - formatCount(0, 'song') -> '0 songs'
 * - formatCount(1, 'track') -> '1 track'
 * - formatCount(1000, 'song') -> '1,000 songs'
 */
export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  const safeCount = Number.isFinite(count) ? count : 0;
  const formatted = new Intl.NumberFormat('en-US').format(safeCount);
  const label = safeCount === 1 ? singular : plural;
  return `${formatted} ${label}`;
}

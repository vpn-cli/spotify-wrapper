import React from 'react';
import { formatCount } from '@/lib/plural';
import { QUEUE_ROWS_SHOWN } from './playback/queueOrder';

/** The queue draws a limited number of rows. This line says that the other songs are still in it. */
export function MoreInQueue({ total }: { total: number }) {
  if (total <= QUEUE_ROWS_SHOWN) return null;
  return (
    <p className="px-4 py-3 text-center font-pixel text-caption font-medium text-[var(--color-text-muted)]">
      Then {formatCount(total - QUEUE_ROWS_SHOWN, 'more song')}
    </p>
  );
}

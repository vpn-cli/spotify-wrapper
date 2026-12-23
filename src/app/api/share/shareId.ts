import { createHash } from 'node:crypto';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ID_LENGTH = 10;

const SHARE_ID = /^[0-9A-Za-z]{10}$/;
const TRACK_ID = /^[0-9A-Za-z]{22}$/;

export const isShareId = (value: unknown): value is string => typeof value === 'string' && SHARE_ID.test(value);

export const isTrackId = (value: unknown): value is string => typeof value === 'string' && TRACK_ID.test(value);

/** The id in the link. It comes from the track id alone, so one song always has one link. */
export function shareIdFor(trackId: string): string {
  let rest = BigInt(`0x${createHash('sha256').update(trackId).digest('hex')}`);
  const base = BigInt(DIGITS.length);
  let id = '';
  while (id.length < ID_LENGTH) {
    id += DIGITS[Number(rest % base)];
    rest /= base;
  }
  return id;
}

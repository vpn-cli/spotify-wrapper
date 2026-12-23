import { createHmac } from 'node:crypto';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ID_LENGTH = 10;

const SHARE_ID = /^[0-9A-Za-z]{10}$/;
const TRACK_ID = /^[0-9A-Za-z]{22}$/;

export const isShareId = (value: unknown): value is string => typeof value === 'string' && SHARE_ID.test(value);

export const isTrackId = (value: unknown): value is string => typeof value === 'string' && TRACK_ID.test(value);

/**
 * The id in the link. One song has one link. The server's own key is in it, so nobody can work out the
 * link of a song and look whether somebody here made it. With a new key, songs get new links and the
 * old links go on working.
 */
export function shareIdFor(trackId: string): string {
  const key = process.env.UPSTASH_REDIS_REST_TOKEN ?? 'no key';
  let rest = BigInt(`0x${createHmac('sha256', key).update(`share:${trackId}`).digest('hex')}`);
  const base = BigInt(DIGITS.length);
  let id = '';
  while (id.length < ID_LENGTH) {
    id += DIGITS[Number(rest % base)];
    rest /= base;
  }
  return id;
}

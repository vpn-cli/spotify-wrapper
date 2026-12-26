"use client";

import { create } from 'zustand';
import { SoundWaves, type SoundWavesProps } from './SoundWaves';
import { VinylRecord, type VinylRecordProps } from './VinylRecord';

/** Counts the likes in the player. */
const useLikeRide = create(() => ({ likes: 0 }));

/**
 * The record and the waves answer a like, one frame after the star. It is not a React transition: on a slow
 * phone the other updates of a playing song held that back for up to 5 seconds, so Snoopy never seemed to come.
 */
export const startLikeRide = () =>
  requestAnimationFrame(() => useLikeRide.setState(({ likes }) => ({ likes: likes + 1 })));

/** These two read the likes themselves, so a like does not draw the whole player again. */
export function LikedRecord(props: Omit<VinylRecordProps, 'likeTrigger'>) {
  return <VinylRecord {...props} likeTrigger={useLikeRide((s) => s.likes)} />;
}

export function LikedWaves(props: Omit<SoundWavesProps, 'likeTrigger'>) {
  return <SoundWaves {...props} likeTrigger={useLikeRide((s) => s.likes)} />;
}

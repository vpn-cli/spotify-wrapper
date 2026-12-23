"use client";

import React from "react";
import { makeGhost, play, prefersReducedMotion } from "./play";
import { songDirection, watchSongDirection } from "./songDirection";
import { cssExitEase, cssSpring } from "@/lib/motion/presets";

export interface SongSwapProps {
  /** The song. A new value plays the change; anything else that changes does not. */
  songKey: string | null | undefined;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  /** How far the old and the new one travel, in px. "cover" slides a whole picture through its frame. */
  travel?: number | "cover";
}

const LEAVE_MS = 160;
/** A cover that loads slowly doesn't hold the change longer than this. */
const PICTURE_WAIT_MS = 600;

/**
 * Song words or a cover that change over with a sense of direction: the old one leaves to the left for
 * the next song and to the right for the previous one, and the new one follows it in. The element itself
 * stays, so the layout and the focus don't move; only a copy of the old one leaves.
 *
 * A class, because only getSnapshotBeforeUpdate sees the old content before React changes it.
 */
export class SongSwap extends React.Component<SongSwapProps, object, HTMLElement | null> {
  private root = React.createRef<HTMLDivElement>();
  private content = React.createRef<HTMLDivElement>();
  private ghost: HTMLElement | null = null;
  private turn = 0;

  componentDidMount() {
    watchSongDirection();
  }

  getSnapshotBeforeUpdate(before: SongSwapProps): HTMLElement | null {
    const content = this.content.current;
    if (!content || !before.songKey || !this.props.songKey || before.songKey === this.props.songKey) return null;
    if (typeof content.animate !== "function" || content.offsetParent === null) return null;
    const ghost = makeGhost(content);
    Object.assign(ghost.style, {
      position: "absolute",
      left: `${content.offsetLeft}px`,
      top: `${content.offsetTop}px`,
      width: `${content.offsetWidth}px`,
      height: `${content.offsetHeight}px`,
    });
    return ghost;
  }

  componentDidUpdate(_before: SongSwapProps, _state: object, ghost: HTMLElement | null) {
    if (ghost) void this.change(ghost);
  }

  componentWillUnmount() {
    this.turn++;
    this.ghost?.remove();
  }

  private async change(ghost: HTMLElement) {
    const root = this.root.current;
    const content = this.content.current;
    if (!root || !content) return;
    const turn = ++this.turn;
    this.ghost?.remove();
    this.ghost = ghost;
    root.append(ghost);

    const isCover = this.props.travel === "cover";
    const direction = songDirection();
    const picture = isCover ? content.querySelector("img") : null;
    if (picture && !picture.complete) {
      // The old cover stays on top until the new one can show.
      await Promise.race([
        picture.decode?.().catch(() => {}),
        new Promise((done) => setTimeout(done, PICTURE_WAIT_MS)),
      ]);
      if (turn !== this.turn) return;
    }

    const isStill = prefersReducedMotion();
    const distance = isCover ? content.offsetWidth : Number(this.props.travel ?? 18);
    const at = (x: number): Keyframe => (isStill ? {} : { transform: `translateX(${x}px)` });
    const leaving = play(
      ghost,
      [
        { opacity: 1, ...at(0) },
        { opacity: isCover && !isStill ? 1 : 0, ...at(-direction * distance) },
      ],
      {
        id: "song-out",
        duration: isCover ? cssSpring.snappy.duration : LEAVE_MS,
        easing: isCover ? cssSpring.snappy.easing : cssExitEase,
        fill: "forwards",
      }
    );
    play(
      content,
      [
        { opacity: isCover && !isStill ? 1 : 0, ...at(direction * distance) },
        { opacity: 1, ...at(0) },
      ],
      { id: "song-in", ...(isStill ? { duration: LEAVE_MS } : cssSpring.snappy) }
    );
    const done = () => {
      ghost.remove();
      if (this.ghost === ghost) this.ghost = null;
    };
    if (leaving) leaving.finished.then(done, done);
    else done();
  }

  render() {
    const { children, className = "", contentClassName = "", travel } = this.props;
    return (
      <div ref={this.root} className={`relative ${travel === "cover" ? "overflow-hidden" : ""} ${className}`}>
        <div ref={this.content} className={`${travel === "cover" ? "w-full h-full" : ""} ${contentClassName}`}>
          {children}
        </div>
      </div>
    );
  }
}

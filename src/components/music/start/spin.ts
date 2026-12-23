/**
 * How the start screen's record turns: it takes a push, it follows a finger, a motor can drive it, and
 * friction brings it to rest. The loop runs only while something moves.
 */
export interface Spin {
  /** Degrees, clockwise. */
  angle: number;
  /** Degrees for each second. */
  speed: number;
}

/** The share of the speed that friction takes in one second (as an exponent). */
const FRICTION = 1.7;
/** How fast the motor brings the record to its speed (as an exponent for each second). */
const MOTOR_PULL = 3.2;
/** Slower than this, the record is at rest. */
export const REST_SPEED = 4;
/** A hard flick must not turn the record so fast that the picture flickers. */
export const TOP_SPEED = 900;
/** A frame that comes late (a busy phone) must not make the record jump. */
const LONGEST_STEP_MS = 50;

export function stepSpin(spin: Spin, dtMs: number, motorSpeed: number | null): Spin {
  const dt = Math.min(dtMs, LONGEST_STEP_MS) / 1000;
  let speed =
    motorSpeed === null
      ? spin.speed * Math.exp(-FRICTION * dt)
      : spin.speed + (motorSpeed - spin.speed) * (1 - Math.exp(-MOTOR_PULL * dt));
  if (motorSpeed === null && Math.abs(speed) < REST_SPEED) speed = 0;
  return { angle: spin.angle + speed * dt, speed };
}

/** The shortest way from one angle to another, in degrees: from 350 to 10 is 20, not -340. */
export function turnBetween(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

export interface Spinner {
  /** Adds speed: a tap, a flick. */
  push(speed: number): void;
  /** A finger holds the record; it turns only with `turn`. */
  hold(): void;
  turn(degrees: number): void;
  /** The finger lets go: the record keeps the speed of the hand. */
  release(): void;
  /** The motor turns the record at this speed; null switches the motor off. */
  drive(speed: number | null): void;
  dispose(): void;
}

/** `onTurning` hears when the record starts to turn and when it comes to rest. */
export function createSpinner(disc: HTMLElement, onTurning: (turning: boolean) => void): Spinner {
  let spin: Spin = { angle: 0, speed: 0 };
  let motor: number | null = null;
  let held = false;
  let frame = 0;
  let lastFrameAt = 0;
  let lastTurnAt = 0;
  let turning = false;

  const report = (next: boolean) => {
    if (next === turning) return;
    turning = next;
    onTurning(next);
  };
  const draw = () => {
    disc.style.transform = `rotate(${spin.angle.toFixed(2)}deg)`;
  };
  const tick = (now: number) => {
    spin = stepSpin(spin, now - lastFrameAt, motor);
    lastFrameAt = now;
    draw();
    if (spin.speed === 0 && motor === null) {
      frame = 0;
      report(false);
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    report(true);
    if (frame || held) return;
    lastFrameAt = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  return {
    push(speed) {
      spin.speed = Math.max(-TOP_SPEED, Math.min(TOP_SPEED, spin.speed + speed));
      run();
    },
    hold() {
      held = true;
      stop();
      spin.speed = 0;
      lastTurnAt = performance.now();
      report(true);
    },
    turn(degrees) {
      const now = performance.now();
      const dt = Math.max(1, now - lastTurnAt) / 1000;
      lastTurnAt = now;
      spin.angle += degrees;
      // A mix with the speed before, so one uneven finger step does not decide the flick.
      spin.speed = Math.max(-TOP_SPEED, Math.min(TOP_SPEED, spin.speed * 0.6 + (degrees / dt) * 0.4));
      draw();
    },
    release() {
      if (!held) return;
      held = false;
      // The hand stopped before it let go: the record stays where it is.
      if (performance.now() - lastTurnAt > 90) spin.speed = 0;
      run();
    },
    drive(speed) {
      motor = speed;
      run();
    },
    dispose() {
      stop();
    },
  };
}

import { describe, expect, it } from 'vitest';
import { stepSpin, turnBetween } from '../spin';

const run = (speed: number, seconds: number, motor: number | null = null) => {
  let spin = { angle: 0, speed };
  for (let i = 0; i < seconds * 60; i++) spin = stepSpin(spin, 1000 / 60, motor);
  return spin;
};

describe('the record of the start screen', () => {
  it('slows down after a push and comes to a full stop', () => {
    const after = run(720, 0.5);
    expect(after.speed).toBeGreaterThan(200);
    expect(after.speed).toBeLessThan(720);
    const end = run(720, 5);
    expect(end.speed).toBe(0);
    // One tap: about a turn and a quarter.
    expect(end.angle).toBeGreaterThan(360);
    expect(end.angle).toBeLessThan(540);
  });

  it('reaches the speed of the motor and keeps it', () => {
    expect(run(0, 3, 198).speed).toBeCloseTo(198, 0);
    expect(run(-600, 3, 198).speed).toBeGreaterThan(190);
  });

  it('does not jump when a frame comes late', () => {
    expect(stepSpin({ angle: 0, speed: 600 }, 2000, null).angle).toBeLessThan(31);
  });

  it('takes the short way round between two finger places', () => {
    expect(turnBetween(350, 10)).toBe(20);
    expect(turnBetween(-170, 170)).toBe(-20);
    expect(turnBetween(10, 40)).toBe(30);
  });
});

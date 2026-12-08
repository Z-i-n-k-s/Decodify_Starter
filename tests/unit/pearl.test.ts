import { describe, expect, it, vi } from 'vitest';

// Pearl.ts imports Phaser for its class; the aiming helper is pure.
vi.mock('phaser', () => ({ default: { Physics: { Arcade: { Sprite: class {} } } } }));

const { aimVelocity } = await import('@/entities/Pearl');

describe('aimVelocity (straight pearl shot)', () => {
  it('points straight at the target', () => {
    const v = aimVelocity(0, 0, 100, 0, 300);
    expect(v.vx).toBeCloseTo(300);
    expect(v.vy).toBeCloseTo(0);
    expect(v.distance).toBeCloseTo(100);
  });

  it('keeps the launch speed on a diagonal', () => {
    const v = aimVelocity(10, 10, -20, 50, 250);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(250);
    expect(v.vx).toBeLessThan(0);
    expect(v.vy).toBeGreaterThan(0);
    expect(v.distance).toBeCloseTo(50);
  });

  it('does not divide by zero when the target is on the mouth', () => {
    const v = aimVelocity(5, 5, 5, 5, 200);
    expect(Number.isFinite(v.vx) && Number.isFinite(v.vy)).toBe(true);
    expect(v.distance).toBe(0);
  });
});

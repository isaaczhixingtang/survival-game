import { describe, expect, it } from 'vitest';
import { createMountainTumble, shouldStartMountainTumble, stepMountainTumble, tumbleImpactDamage, isAtMountainBase } from '../src/game/mountainTumble';

describe('mountain tumble', () => {
  it('starts on any descent within the mountain footprint in eligible modes', () => {
    expect(shouldStartMountainTumble(0, 250, 350, true)).toBe(false);
    expect(shouldStartMountainTumble(-1, 250, 350, true)).toBe(false);
    expect(shouldStartMountainTumble(0.001, 250, 350, true)).toBe(true);
    expect(shouldStartMountainTumble(0.8, 250, 350, true)).toBe(true);
    expect(shouldStartMountainTumble(2, 250, 350, true)).toBe(true);
    expect(shouldStartMountainTumble(40, 0, 0, true)).toBe(false);
    expect(shouldStartMountainTumble(40, 250, 350, false)).toBe(false);
  });
  it('never settles on a flat ledge halfway up and keeps rolling off it', () => {
    const state = createMountainTumble({ x: 300, y: 40.45, z: 350 }, { x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 360; i++) {
      expect(stepMountainTumble(state, 1 / 120, () => 40, () => {})).toBe(false);
    }
    expect(state.position.x).toBeGreaterThan(304);
    expect(state.roll).toBeGreaterThan(1);
    expect(state.quietTime).toBe(0);
  });

  it('crosses successive terraces and bumps and only settles on low ground at the base', () => {
    const height = (x: number, z: number) => Math.max(0, Math.floor((180 - Math.hypot(x - 250, z - 350)) / 10) * 4);
    for (const delta of [1 / 30, 1 / 60, 1 / 144]) {
      const state = createMountainTumble({ x: 300, y: height(300, 350) + 3, z: 350 }, { x: 0, y: -2, z: 0 }, true);
      let settled = false;
      let impacts = 0;
      for (let time = 0; time < 120 && !settled; time += delta) {
        settled = stepMountainTumble(state, delta, height, () => impacts++);
        if (!isAtMountainBase(state.position.x, state.position.z, height(state.position.x, state.position.z))) {
          expect(settled).toBe(false);
        }
      }
      expect(settled).toBe(true);
      expect(Math.hypot(state.position.x - 250, state.position.z - 350)).toBeGreaterThanOrEqual(170);
      expect(state.position.y).toBeLessThan(3.5);
      expect(impacts).toBeGreaterThan(3);
    }
  });

  it('scales injury with closing force', () => {
    expect(tumbleImpactDamage(2)).toBe(0);
    expect(tumbleImpactDamage(12)).toBeGreaterThan(tumbleImpactDamage(6));
  });
  it('bounces on separate contacts, rolls downhill, then settles on flat ground', () => {
    const height = (x: number) => Math.max(0, 15 - x * 0.42 + Math.sin(x * 0.7) * 0.5);
    const state = createMountainTumble({ x: 0, y: 18, z: 0 }, { x: 2, y: -3, z: 0 });
    const hits: number[] = [];
    let settled = false;
    for (let i = 0; i < 7200 && !settled; i++) settled = stepMountainTumble(state, 1 / 120, height, damage => hits.push(damage));
    expect(hits.length).toBeGreaterThan(1);
    expect(state.position.x).toBeGreaterThan(35);
    expect(state.roll).toBeGreaterThan(2);
    expect(settled).toBe(true);
  });
  it('keeps rolling across a flat shelf halfway down instead of blacking out', () => {
    const height = (x: number) => x < 345 ? 32 : Math.max(0, 32 - (x - 345) * 0.45);
    const state = createMountainTumble({ x: 320, y: 32.45, z: 350 }, { x: 0, y: 0, z: 0 }, true);
    let settled = false;
    for (let i = 0; i < 1200; i++) {
      settled = stepMountainTumble(state, 1 / 120, height, () => {});
      expect(settled).toBe(false);
    }
    expect(state.position.x).toBeGreaterThan(345);
    for (let i = 0; i < 12000 && !settled; i++) {
      settled = stepMountainTumble(state, 1 / 120, height, () => {});
      if (state.position.x < 415 || height(state.position.x) > 3) expect(settled).toBe(false);
    }
    expect(settled).toBe(true);
    expect(height(state.position.x)).toBeLessThanOrEqual(3);
  });

  it('water cushions entry and settles the body afloat instead of under the sea', () => {
    const state = createMountainTumble({ x: 0, y: 2, z: 0 }, { x: 18, y: -8, z: 0 });
    let hits = 0, done = false;
    for (let i = 0; i < 360; i++) done = stepMountainTumble(state, 1 / 120, () => -4, () => hits++, -0.5);
    expect(done).toBe(true);
    expect(hits).toBe(0);
    expect(state.position.y).toBeCloseTo(-0.05);
    expect(Math.abs(state.velocity.x)).toBeLessThan(0.1);
  });

  it('resting contact causes no repeated injuries and settles across frame rates', () => {
    for (const delta of [1 / 30, 1 / 60, 1 / 144]) {
      const state = createMountainTumble({ x: 0, y: 0.45, z: 0 }, { x: 0, y: 0, z: 0 });
      let hits = 0, done = false;
      for (let t = 0; t < 2; t += delta) done = stepMountainTumble(state, delta, () => 0, () => hits++);
      expect(hits).toBe(0);
      expect(done).toBe(true);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { fallOutcome, recoveryPose } from '../src/game/fallRecovery';

describe('fall landing policy', () => {
  it('recovers from 8 through exactly 20 blocks and kills above 20', () => {
    expect(fallOutcome(7.99, 'normal')).toBe('none');
    expect(fallOutcome(8, 'normal')).toBe('recover');
    expect(fallOutcome(20, 'normal')).toBe('recover');
    expect(fallOutcome(20.01, 'normal')).toBe('die');
  });
  it('only exempts bouncy physics from the new behavior', () => {
    for (const mode of ['normal', 'moon']) {
      expect(fallOutcome(8, mode)).toBe('recover');
      expect(fallOutcome(21, mode)).toBe('die');
    }
    expect(fallOutcome(8, 'bouncy')).toBe('none');
    expect(fallOutcome(21, 'bouncy')).toBe('none');
  });
});

describe('recovery sequence', () => {
  it('blacks out, blinks, opens facing down, pushes up and stands', () => {
    expect(recoveryPose(2).opening).toBe(0);
    expect(recoveryPose(3.4).opening).toBeCloseTo(0.25);
    expect(recoveryPose(4.1).opening).toBe(0);
    expect(recoveryPose(4.9)).toMatchObject({ opening: 1, height: 0.25, pitch: -1.3, done: false });
    expect(recoveryPose(5.7).height).toBeGreaterThan(0.25);
    expect(recoveryPose(7).height).toBeGreaterThan(0.85);
    expect(recoveryPose(7.6)).toMatchObject({ opening: 1, height: 1.6, done: true });
  });
});

import { describe, expect, it } from 'vitest';
import { advanceWalkSwing, walkSwingOffset } from '../src/game/walkSwing';

describe('walking hand swing', () => {
    it('moves through alternating strides and settles after stopping', () => {
        let state = { phase: 0, strength: 0 };
        for (let i = 0; i < 30; i++) state = advanceWalkSwing(state, 1 / 60, true);
        expect(state.strength).toBeGreaterThan(0.98);
        const first = Math.sin(state.phase);
        for (let i = 0; i < 29; i++) state = advanceWalkSwing(state, 1 / 60, true);
        expect(first * Math.sin(state.phase)).toBeLessThan(0);
        for (let i = 0; i < 60; i++) state = advanceWalkSwing(state, 1 / 60, false);
        expect(walkSwingOffset(state)).toEqual({ y: 0, z: 0, rotationX: 0 });
    });

    it('takes each hand behind the camera on alternating strides', () => {
        const rightBack = walkSwingOffset({ phase: 3 * Math.PI / 2, strength: 1 }, 1);
        const leftForward = walkSwingOffset({ phase: 3 * Math.PI / 2, strength: 1 }, -1);
        expect(-0.7 + rightBack.z).toBeGreaterThan(0);
        expect(-0.7 + leftForward.z).toBeLessThan(-0.1);
        expect(walkSwingOffset({ phase: Math.PI / 2, strength: 1 }, -1).z).toBeCloseTo(rightBack.z);
    });

    it('swings on a constant-length arc without a forward thrust', () => {
        for (const strength of [0, 0.25, 0.5, 1]) {
            for (let phase = 0; phase < Math.PI * 2; phase += 0.1) {
                const pose = walkSwingOffset({ phase, strength });
                expect(Math.hypot(pose.y, pose.z - 0.6)).toBeCloseTo(0.6);
                expect(-0.7 + pose.z).toBeGreaterThanOrEqual(-0.7);
                expect(pose.y).toBeLessThanOrEqual(0.00001);
            }
        }
    });

    it('blends consistently at different frame rates', () => {
        const run = (dt: number, frames: number) => {
            let state = { phase: 0, strength: 0 };
            for (let i = 0; i < frames; i++) state = advanceWalkSwing(state, dt, true);
            return state;
        };
        expect(run(1 / 30, 30).strength).toBeCloseTo(run(1 / 60, 60).strength, 8);
    });
});

import { describe, expect, it } from 'vitest';
import { advanceWalkSwing, walkSwingOffset } from '../src/game/walkSwing';

describe('walking hand swing', () => {
    it('moves through alternating strides and settles after stopping', () => {
        let state = { phase: 0, strength: 0 };
        for (let i = 0; i < 30; i++) state = advanceWalkSwing(state, 1 / 60, true);
        expect(state.strength).toBeGreaterThan(0.98);
        const first = walkSwingOffset(state).y;
        for (let i = 0; i < 19; i++) state = advanceWalkSwing(state, 1 / 60, true);
        expect(first * walkSwingOffset(state).y).toBeLessThan(0);
        for (let i = 0; i < 60; i++) state = advanceWalkSwing(state, 1 / 60, false);
        expect(walkSwingOffset(state)).toEqual({ y: 0, z: 0 });
    });

    it('takes each hand behind the camera on alternating strides', () => {
        const rightBack = walkSwingOffset({ phase: Math.PI / 2, strength: 1 }, 1);
        const leftForward = walkSwingOffset({ phase: Math.PI / 2, strength: 1 }, -1);
        expect(-0.7 + rightBack.z).toBeGreaterThan(0);
        expect(-0.7 + leftForward.z).toBeLessThan(-0.7);
        expect(walkSwingOffset({ phase: 3 * Math.PI / 2, strength: 1 }, -1).z).toBeCloseTo(rightBack.z);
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

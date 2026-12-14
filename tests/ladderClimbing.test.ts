import { describe, expect, it } from 'vitest';
import { ladderClimbInput, shouldReleaseLadder } from '@/game/ladderClimbing';

describe('ladder controls', () => {
    it('climbs in either direction and holds without input', () => {
        expect(ladderClimbInput(true, false)).toBe(1);
        expect(ladderClimbInput(false, true)).toBe(-1);
        expect(ladderClimbInput(false, false)).toBe(0);
        expect(ladderClimbInput(true, true)).toBe(0);
    });
    it('releases on sideways movement, turning away, or loss of the ladder', () => {
        expect(shouldReleaseLadder(true, false, 1)).toBe(false);
        expect(shouldReleaseLadder(true, true, 1)).toBe(true);
        expect(shouldReleaseLadder(true, false, 0)).toBe(true);
        expect(shouldReleaseLadder(false, false, 1)).toBe(true);
    });
});

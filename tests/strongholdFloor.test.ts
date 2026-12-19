import { describe, expect, it } from 'vitest';
import { strongholdRemainsFloor } from '../src/game/strongholdFloor';

describe('stronghold remains floor support', () => {
    it.each([0, 4, 8, 12])('selects slab +%s below a body instead of the overhead ceiling', height => {
        expect(strongholdRemainsFloor(520, 930, 3 + height + 0.2, 3, 2.9)).toBe(3 + height);
    });
    it('leaves the alternating ladder openings open to the lower floor', () => {
        expect(strongholdRemainsFloor(526, 930, 7.1, 3, 2.9)).toBe(3);
        expect(strongholdRemainsFloor(514, 930, 11.1, 3, 2.9)).toBe(7);
        expect(strongholdRemainsFloor(520, 924, 15.1, 3, 2.9)).toBe(11);
    });
    it('falls back to terrain beyond the slab edge or below the building', () => {
        expect(strongholdRemainsFloor(529, 930, 11, 3, 2.9)).toBe(2.9);
        expect(strongholdRemainsFloor(520, 930, 2, 3, 1)).toBe(1);
    });
});

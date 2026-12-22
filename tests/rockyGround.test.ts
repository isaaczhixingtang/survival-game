import { describe, expect, it } from 'vitest';
import { rockyHoleDepth, rockyHoleKey, ROCKY_HOLE_DEPTH, ROCKY_HOLE_RADIUS } from '../src/game/rockyGround';

describe('rocky ground holes', () => {
    it('snaps a mined location to a visible terrain vertex', () => {
        expect(rockyHoleKey(421.1, 49)).toBe('420,50');
        const holes = new Set([rockyHoleKey(421.1, 49)]);
        expect(rockyHoleDepth(420, 50, holes)).toBe(ROCKY_HOLE_DEPTH);
        expect(rockyHoleDepth(420 + ROCKY_HOLE_RADIUS, 50, holes)).toBe(0);
        expect(rockyHoleDepth(422.5, 50, holes)).toBeGreaterThan(0);
    });

    it('restores the same shallow surface after serialization and does not stack overlapping holes', () => {
        const holes = new Set(['420,50', '422.5,50']);
        const restored = new Set<string>(JSON.parse(JSON.stringify([...holes])));
        expect(rockyHoleDepth(421, 50, restored)).toBe(rockyHoleDepth(421, 50, holes));
        expect(rockyHoleDepth(421, 50, restored)).toBeLessThanOrEqual(ROCKY_HOLE_DEPTH);
        expect(rockyHoleDepth(500, 50, restored)).toBe(0);
    });
});

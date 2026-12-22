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

describe('deep rocky mining', () => {
    it('uses the deepest absolute layer and reads legacy holes', async () => {
        const { rockyHoleLayers } = await import('../src/game/rockyGround');
        const holes = ['420,50', '420,50,12', '420,50,3'];
        expect(rockyHoleLayers('420,50', holes)).toBe(12);
        expect(rockyHoleDepth(420, 50, holes)).toBeCloseTo(9.6);
        expect(rockyHoleLayers('420,50', ['420,50'])).toBe(1);
    });

    it('generates a deterministic 18-piece deposit at about y -30 to -40', async () => {
        const { graniteDepositAt, graniteLayer } = await import('../src/game/rockyGround');
        const x = Array.from({ length: 70 }, (_, i) => 335 + i * 2.5).find(x => graniteDepositAt(x, 50))!;
        const base = 3;
        const layers = Array.from({ length: 60 }, (_, i) => i + 1).filter(layer => graniteLayer(base, layer, x, 50));
        expect(layers).toHaveLength(9);
        expect(layers.length * 2).toBe(18);
        expect(base - layers[0] * ROCKY_HOLE_DEPTH).toBeLessThanOrEqual(-30);
        expect(base - layers[8] * ROCKY_HOLE_DEPTH).toBeGreaterThan(-40);
        expect(graniteDepositAt(x, 50)).toBe(graniteDepositAt(x, 50));
    });
});

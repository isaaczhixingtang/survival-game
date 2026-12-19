import { describe, expect, it } from 'vitest';
import { CAPITAL, CAPITAL_WALLS, CAPITAL_TREES, CAPITAL_OBJECTS, CAPITAL_LADDERS, capitalTerrainHeight } from '../src/game/capitalStronghold';

describe('capital island blueprint', () => {
    it('is exactly 5000 blocks from Stronghold 1 and leaves all existing islands untouched', () => {
        expect(Math.hypot(CAPITAL.x - 520, CAPITAL.z - 930)).toBe(5000);
        for (const [x, z] of [[0, 0], [350, -350], [-150, -350], [250, 350], [-350, 250], [420, 50], [0, -480], [350, 650], [520, 650], [520, 930]]) {
            expect(capitalTerrainHeight(x, z, 17)).toBe(17);
            expect(Math.hypot(CAPITAL.x - x, CAPITAL.z - z)).toBeGreaterThan(4800);
        }
    });
    it('keeps a flat castle site and a complete ocean ring despite arbitrary procedural mountains', () => {
        for (let x = -28; x <= 28; x += 2) for (let z = -28; z <= 28; z += 2) expect(capitalTerrainHeight(CAPITAL.x + x, CAPITAL.z + z, 90)).toBe(3);
        for (const radius of [110, 150, 400, 849]) for (let angle = 0; angle < 6.28; angle += .1) {
            expect(capitalTerrainHeight(CAPITAL.x + Math.cos(angle) * radius, CAPITAL.z + Math.sin(angle) * radius, 90)).toBeCloseTo(-8);
        }
        expect(capitalTerrainHeight(CAPITAL.x + 1100, CAPITAL.z, 90)).toBe(90);
    });
    it('limits all walls and three ladders to the five-block first level with no upper floors', () => {
        expect(new Set(CAPITAL_WALLS.map(w => w.maxY))).toEqual(new Set([8]));
        expect(Math.min(...CAPITAL_WALLS.map(w => w.minY))).toBe(3);
        expect(CAPITAL_LADDERS).toHaveLength(3);
        expect(CAPITAL_LADDERS.every(l => l.bottom === 3 && l.top === 8)).toBe(true);
    });
    it('leaves human-sized main, rear room and tower entrances open', () => {
        const blocked = (x: number, z: number) => CAPITAL_WALLS.some(b => b.minY < 4.8 && Math.abs(CAPITAL.x + x - (b.minX + .5)) < .9 && Math.abs(CAPITAL.z + z - (b.minZ + .5)) < .9);
        for (const z of [19, 20, 21]) expect(blocked(0, z)).toBe(false);
        for (const z of [-8, -7, -6]) expect(blocked(-10, z)).toBe(false);
        for (const side of [-1, 1]) for (const [x, z] of [[15, 16], [16, 17], [17, 18], [18, 20]]) expect(blocked(side * x, z)).toBe(false);
    });
    it('matches the furnishing inventory and keeps deterministic harvestable trees clear of the castle', () => {
        const count = (type: string) => CAPITAL_OBJECTS.filter(o => o.type === type).length;
        expect(['crafting_bench', 'furnace', 'chest', 'bed', 'gold_block', 'iron_block'].map(count)).toEqual([1, 1, 2, 6, 3, 7]);
        expect(new Set(CAPITAL_OBJECTS.map(o => o.id)).size).toBe(20);
        expect(CAPITAL_TREES).toHaveLength(64);
        expect(CAPITAL_TREES.every(t => Math.hypot(t.x - CAPITAL.x, t.z - CAPITAL.z) >= 48.99)).toBe(true);
    });
});

import { describe, expect, it } from 'vitest';
import { CAPITAL, CAPITAL_WALLS, CAPITAL_TREES, CAPITAL_OBJECTS, CAPITAL_LADDERS, CAPITAL_ENTRANCE_BANNERS, CAPITAL_METALS, CAPITAL_HORSE_PEN, CAPITAL_PEN_OBJECTS, capitalTerrainHeight } from '../src/game/capitalStronghold';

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
    it('fits eleven beds in each of four rows, clear of walls, furniture and the rear entrance', () => {
        const beds = CAPITAL_OBJECTS.filter(o => o.type === 'bed');
        for (const z of [-17.8, -17.8 + 7 / 3, -17.8 + 14 / 3, -10.8]) {
            const row = beds.filter(b => Math.abs(b.z - (CAPITAL.z + z)) < .01).sort((a, b) => a.x - b.x);
            expect(row).toHaveLength(11);
            for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBeGreaterThanOrEqual(1.09);
        }
        const rows = [-17.8, -17.8 + 7 / 3, -17.8 + 14 / 3, -10.8];
        for (let i = 1; i < rows.length; i++) expect(rows[i] - rows[i - 1] - 1.6).toBeGreaterThan(.7);
        for (const bed of beds) {
            expect(CAPITAL_WALLS.some(w => bed.x + .45 > w.minX && bed.x - .45 < w.maxX && bed.z + .8 > w.minZ && bed.z - .8 < w.maxZ)).toBe(false);
            expect(CAPITAL_OBJECTS.filter(o => o.type !== 'bed').some(o => Math.abs(o.x - bed.x) < .95 && Math.abs(o.z - bed.z) < 1.3)).toBe(false);
            expect(bed.x - .45).toBeGreaterThan(CAPITAL.x - 8);
        }
    });
    it('matches the furnishing inventory and keeps deterministic harvestable trees clear of the castle', () => {
        const count = (type: string) => CAPITAL_OBJECTS.filter(o => o.type === type).length;
        expect(['crafting_bench', 'furnace', 'chest', 'bed', 'gold_block', 'iron_block'].map(count)).toEqual([1, 1, 2, 44, 3, 7]);
        expect(new Set(CAPITAL_OBJECTS.map(o => o.id)).size).toBe(58);
        expect(CAPITAL_TREES).toHaveLength(64);
        expect(CAPITAL_TREES.every(t => Math.hypot(t.x - CAPITAL.x, t.z - CAPITAL.z) >= 48.99)).toBe(true);
    });
    it('puts a five-by-five pen inside the courtyard across from the metal blocks', () => {
        const perimeter = CAPITAL_PEN_OBJECTS.filter(o => o.type !== 'hay_bale');
        expect(perimeter.filter(o => o.type === 'fence')).toHaveLength(15);
        const gate = perimeter.find(o => o.type === 'fence_gate')!;
        expect(perimeter).toHaveLength(16);
        expect(gate).toMatchObject({ x: CAPITAL_HORSE_PEN.x, z: CAPITAL_HORSE_PEN.z + 2, rotation: 0 });
        for (const piece of perimeter) {
            expect(Math.max(Math.abs(piece.x - CAPITAL_HORSE_PEN.x), Math.abs(piece.z - CAPITAL_HORSE_PEN.z))).toBe(2);
            expect(piece.x).toBeGreaterThan(CAPITAL.x - 17);
            expect(piece.x).toBeLessThan(CAPITAL.x - 10);
            expect(piece.z).toBeGreaterThan(CAPITAL.z - 7);
            expect(piece.z).toBeLessThan(CAPITAL.z + 15);
            expect(CAPITAL_WALLS.some(w => Math.abs(piece.x - (w.minX + .5)) < 1 &&
                Math.abs(piece.z - (w.minZ + .5)) < 1)).toBe(false);
            expect(capitalTerrainHeight(piece.x, piece.z, 20)).toBe(piece.y);
        }
        for (const metal of CAPITAL_METALS) {
            expect(metal.x).toBeGreaterThan(CAPITAL.x);
            expect(Math.abs(metal.z - CAPITAL_HORSE_PEN.z)).toBeLessThanOrEqual(2);
        }
        const hay = CAPITAL_PEN_OBJECTS.filter(o => o.type === 'hay_bale');
        expect(hay).toHaveLength(2);
        expect(hay[0].x).toBe(hay[1].x);
        expect(hay[0].z).toBe(hay[1].z);
        expect(hay[1].y - hay[0].y).toBeCloseTo(.76);
    });
    it('flanks the exterior doorway and groups all ten metal blocks on the right in the courtyard', () => {
        expect(CAPITAL_ENTRANCE_BANNERS.map(banner => banner.x - CAPITAL.x)).toEqual([-4, 4]);
        expect(CAPITAL_ENTRANCE_BANNERS.every(banner => banner.z > CAPITAL.z + 20.5)).toBe(true);
        const metals = CAPITAL_OBJECTS.filter(obj => obj.type === 'iron_block' || obj.type === 'gold_block');
        expect(metals).toHaveLength(10);
        for (const metal of metals) {
            expect(metal.x - CAPITAL.x).toBeGreaterThan(10);
            expect(metal.x - CAPITAL.x).toBeLessThan(17);
            expect(metal.z - CAPITAL.z).toBeGreaterThan(-6);
            expect(metal.z - CAPITAL.z).toBeLessThan(11);
            expect(CAPITAL_OBJECTS.filter(obj => obj !== metal).every(obj =>
                Math.abs(obj.x - metal.x) >= .9 || Math.abs(obj.z - metal.z) >= .9)).toBe(true);
            expect(CAPITAL_METALS.find(slot => slot.id === metal.id)).toMatchObject({ x: metal.x, z: metal.z });
        }
    });
});

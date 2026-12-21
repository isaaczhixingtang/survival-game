import { describe, expect, it } from 'vitest';
import { CAPITAL, CAPITAL_WALLS, CAPITAL_UPPER_WALLS, CAPITAL_UPPER_WALL_Y, CAPITAL_DECK_EXTENSION, CAPITAL_QUANTOM_GRASS, CAPITAL_ELEMENTIUM_ESSENCE, CAPITAL_ROOF, CAPITAL_ROOF_HATCH, CAPITAL_ROOF_Y, CAPITAL_TREES, CAPITAL_OBJECTS, CAPITAL_LADDERS, CAPITAL_ENTRANCE_BANNERS, CAPITAL_METALS, CAPITAL_HORSE_PEN, CAPITAL_PEN_BOUNDS, CAPITAL_PEN_OBJECTS, capitalTerrainHeight } from '../src/game/capitalStronghold';
import { CAPITAL_SOLIDS, CAPITAL_THIRD_FLOOR, CAPITAL_THIRD_FLOOR_Y, CAPITAL_THIRD_HATCH, CAPITAL_THIRD_OPENING, CAPITAL_THIRD_PILLARS, CAPITAL_THIRD_ROOF, CAPITAL_THIRD_ROOF_Y, CAPITAL_THIRD_TORCHES, CAPITAL_THIRD_WALLS, CAPITAL_FOURTH_ROOF, CAPITAL_FOURTH_ROOF_Y, CAPITAL_FOURTH_PILLARS, CAPITAL_FOURTH_TORCHES, CAPITAL_FOURTH_WALLS, CAPITAL_TOWER_WALLS, CAPITAL_TOWER_TOP_Y } from '../src/game/capitalStronghold';

describe('capital island blueprint', () => {
    it('assigns each volume of masonry to one source box', () => {
        const overlapping = CAPITAL_SOLIDS.some((a, index) => CAPITAL_SOLIDS.slice(index + 1).some(b =>
            a.minX < b.maxX - 1e-7 && a.maxX > b.minX + 1e-7 &&
            a.minY < b.maxY - 1e-7 && a.maxY > b.minY + 1e-7 &&
            a.minZ < b.maxZ - 1e-7 && a.maxZ > b.minZ + 1e-7
        ));
        expect(overlapping).toBe(false);
    });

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
    it('covers the courtyard and rear room with a single-level roof while leaving a clear ladder hatch', () => {
        const covered = (x: number, z: number) => CAPITAL_ROOF.some(b =>
            x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
        const hatch = CAPITAL_ROOF_HATCH;
        for (let x = -18; x <= 18; x++) for (let z = -20; z <= 20; z++) {
            if (Math.abs(x) >= 14 && z >= 16) continue; // Open tower approaches.
            const worldX = CAPITAL.x + x, worldZ = CAPITAL.z + z;
            if (worldX >= hatch.minX && worldX <= hatch.maxX && worldZ >= hatch.minZ && worldZ <= hatch.maxZ) continue;
            expect(covered(worldX, worldZ)).toBe(true);
        }
        expect(CAPITAL_ROOF.every(b => b.minY === 8 && b.maxY === CAPITAL_ROOF_Y)).toBe(true);
        const [ladder] = CAPITAL_LADDERS;
        for (const x of [ladder.x - .9, ladder.x - .1]) for (const z of [ladder.z - .4, ladder.z + .4]) {
            expect(covered(x, z)).toBe(false);
        }
    });
    it('leaves both stair shafts open and builds exactly four full courses above the fourth roof', () => {
        const lowerLadders = CAPITAL_LADDERS.filter(l => l.bottom === CAPITAL.baseY);
        expect(lowerLadders).toHaveLength(1);
        expect(lowerLadders.every(l => l.top === CAPITAL_ROOF_Y)).toBe(true);
        for (const side of [-1, 1]) {
            const towerX = CAPITAL.x + side * 18;
            const towerZ = CAPITAL.z + 20;
            const walls = CAPITAL_WALLS.filter(w => w.maxY === CAPITAL_ROOF_Y &&
                Math.abs((w.minX + w.maxX) / 2 - towerX) <= 4 &&
                Math.abs((w.minZ + w.maxZ) / 2 - towerZ) <= 4);
            expect(walls.length).toBeGreaterThan(12);
            const ring = CAPITAL_TOWER_WALLS.filter(w => w.minY === CAPITAL_FOURTH_ROOF_Y &&
                Math.abs(w.minX + .5 - towerX) <= 4 && Math.abs(w.minZ + .5 - towerZ) <= 4);
            expect(ring.length).toBeGreaterThan(walls.length);
            expect(ring.every(w => w.maxY - w.minY === 4 && w.maxY === CAPITAL_TOWER_TOP_Y)).toBe(true);
            for (const b of CAPITAL_ROOF) {
                const dx = Math.max(b.minX - towerX, 0, towerX - b.maxX);
                const dz = Math.max(b.minZ - towerZ, 0, towerZ - b.maxZ);
                expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(4.5);
            }
        }
    });

    it('covers the centered 18-by-18 garden opening with a flat fourth roof and retains the lower openings', () => {
        const opening = CAPITAL_THIRD_OPENING;
        expect([opening.maxX - opening.minX, opening.maxZ - opening.minZ]).toEqual([18, 18]);
        expect([(opening.minX + opening.maxX) / 2, (opening.minZ + opening.maxZ) / 2]).toEqual([CAPITAL.x, CAPITAL.z]);
        const overlaps = (a: typeof opening, b: typeof opening) =>
            a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
        expect(CAPITAL_SOLIDS.filter(box => box.maxY > CAPITAL_ROOF_Y && box.maxY < CAPITAL_FOURTH_ROOF_Y)
            .some(box => overlaps(box, opening))).toBe(false);
        expect(CAPITAL_FOURTH_ROOF.every(box => box.minY === CAPITAL_FOURTH_ROOF_Y - .5 &&
            box.maxY === CAPITAL_FOURTH_ROOF_Y)).toBe(true);
        expect(CAPITAL_THIRD_FLOOR.some(box => overlaps(box, CAPITAL_THIRD_HATCH))).toBe(false);
        // Sample on both sides of the half-tile cuts, including the opening's corners.
        for (let z = -20.25; z < 15.5; z += .5) for (let x = -18.25; x < 18.5; x += .5) {
            const worldX = CAPITAL.x + x, worldZ = CAPITAL.z + z;
            const contains = (box: typeof opening) => worldX > box.minX && worldX < box.maxX &&
                worldZ > box.minZ && worldZ < box.maxZ;
            expect(CAPITAL_THIRD_FLOOR.filter(contains)).toHaveLength(Number(!contains(opening) && !contains(CAPITAL_THIRD_HATCH)));
            expect(CAPITAL_THIRD_ROOF.filter(contains)).toHaveLength(Number(!contains(opening)));
            expect(CAPITAL_FOURTH_ROOF.filter(contains)).toHaveLength(1);
        }
        for (const side of [-1, 1]) {
            expect([...CAPITAL_THIRD_FLOOR, ...CAPITAL_THIRD_ROOF, ...CAPITAL_FOURTH_ROOF].some(box => overlaps(box, {
                minX: CAPITAL.x + side * 18 - 2, maxX: CAPITAL.x + side * 18 + 2,
                minZ: CAPITAL.z + 18, maxZ: CAPITAL.z + 22
            }))).toBe(false);
        }
    });

    it('supports the roof on six third-floor pillars and lines the three-course perimeter with inward-facing torches', () => {
        expect(CAPITAL_THIRD_PILLARS).toHaveLength(6);
        for (const pillar of CAPITAL_THIRD_PILLARS) {
            expect(pillar.minY).toBe(CAPITAL_THIRD_FLOOR_Y);
            expect(CAPITAL_THIRD_ROOF.some(box => box.minY === pillar.maxY &&
                box.minX <= pillar.minX && box.maxX >= pillar.maxX &&
                box.minZ <= pillar.minZ && box.maxZ >= pillar.maxZ)).toBe(true);
        }
        for (const wall of CAPITAL_THIRD_WALLS) {
            expect(wall.minY).toBe(CAPITAL_THIRD_FLOOR_Y);
            expect(wall.maxY - wall.minY).toBe(3);
        }
        expect(CAPITAL_THIRD_TORCHES).toHaveLength(22);
        for (const { x, y, z, normal } of CAPITAL_THIRD_TORCHES) {
            const wallX = x - .52 * normal.x, wallZ = z - .52 * normal.z;
            expect(CAPITAL_THIRD_WALLS.some(box => wallX > box.minX && wallX < box.maxX &&
                wallZ > box.minZ && wallZ < box.maxZ && y > box.minY && y + .65 < box.maxY)).toBe(true);
            expect((CAPITAL.x - x) * normal.x + (CAPITAL.z - z) * normal.z).toBeGreaterThan(0);
        }
    });
    it('copies the third-floor perimeter, pillars and inward-facing torches to the fourth floor', () => {
        const height = CAPITAL_FOURTH_ROOF_Y - CAPITAL_THIRD_ROOF_Y;
        for (const [third, fourth] of [[CAPITAL_THIRD_WALLS, CAPITAL_FOURTH_WALLS], [CAPITAL_THIRD_PILLARS, CAPITAL_FOURTH_PILLARS]]) {
            expect(fourth).toEqual(third.map(box => ({ ...box, minY: box.minY + height, maxY: box.maxY + height })));
        }
        expect(CAPITAL_FOURTH_TORCHES).toHaveLength(CAPITAL_THIRD_TORCHES.length);
        CAPITAL_FOURTH_TORCHES.forEach(({ y, ...anchor }, i) => {
            const { y: thirdY, ...thirdAnchor } = CAPITAL_THIRD_TORCHES[i];
            expect(anchor).toEqual(thirdAnchor);
            expect(y - thirdY).toBeCloseTo(height);
        });
    });

    it('continues the exterior footprint and leaves a door and stair shaft in each tower', () => {
        const cell = (boxes: typeof CAPITAL_WALLS, x: number, z: number) => boxes.find(box =>
            box.minX === CAPITAL.x + x - .5 && box.minZ === CAPITAL.z + z - .5);
        const external = CAPITAL_WALLS.filter(box => box.minZ !== CAPITAL.z - 7.5 || Math.abs(box.minX + .5 - CAPITAL.x) === 18);
        const upperExterior = [...CAPITAL_UPPER_WALLS, ...CAPITAL_TOWER_WALLS.filter(box => box.minY < CAPITAL_UPPER_WALL_Y)];
        for (const box of external) {
            expect(cell(upperExterior, box.minX + .5 - CAPITAL.x, box.minZ + .5 - CAPITAL.z)).toBeDefined();
        }
        expect(CAPITAL_UPPER_WALLS.every(box => box.minY === CAPITAL_ROOF_Y && box.maxY === CAPITAL_UPPER_WALL_Y)).toBe(true);
        expect(CAPITAL_UPPER_WALL_Y - CAPITAL_ROOF_Y).toBe(5);
        for (const side of [-1, 1]) {
            for (const floor of [CAPITAL_ROOF_Y, CAPITAL_THIRD_FLOOR_Y, CAPITAL_THIRD_ROOF_Y]) {
                const header = CAPITAL_TOWER_WALLS.find(box => box.minX === CAPITAL.x + side * 15 - .5 &&
                    box.minZ === CAPITAL.z + 17.5 && box.minY >= floor && box.minY < floor + 3);
                expect(header?.minY).toBe(floor + 2.5);
            }
            const shaftX = CAPITAL.x + side * 18;
            const shaftZ = CAPITAL.z + 20;
            expect([...CAPITAL_DECK_EXTENSION, ...upperExterior].some(box =>
                shaftX > box.minX && shaftX < box.maxX && shaftZ > box.minZ && shaftZ < box.maxZ)).toBe(false);
        }
    });

    it('lines the shallow pool with grass and leaves the hatch and its landing clear', () => {
        const covers = (boxes: typeof CAPITAL_WALLS, x: number, z: number) => boxes.some(box =>
            CAPITAL.x + x > box.minX && CAPITAL.x + x < box.maxX && CAPITAL.z + z > box.minZ && CAPITAL.z + z < box.maxZ);
        const supported = [...CAPITAL_ROOF, ...CAPITAL_DECK_EXTENSION];
        for (let z = -19; z <= 19; z++) for (let x = -17; x <= 17; x++) {
            const grass = covers(CAPITAL_QUANTOM_GRASS, x, z);
            const essence = covers(CAPITAL_ELEMENTIUM_ESSENCE, x, z);
            if (x >= 14 && z >= -8 && z <= -2 || covers([...CAPITAL_UPPER_WALLS, ...CAPITAL_TOWER_WALLS], x, z) || !covers(supported, x, z)) {
                expect(grass || essence).toBe(false);
            } else {
                expect(grass).not.toBe(essence);
            }
        }
        for (const box of CAPITAL_ELEMENTIUM_ESSENCE) {
            expect(box.minY).toBe(CAPITAL_ROOF_Y);
            expect(box.maxY - box.minY).toBeCloseTo(.055);
        }
        expect(covers(CAPITAL_QUANTOM_GRASS, 0, -19)).toBe(true);
        expect(covers(CAPITAL_ELEMENTIUM_ESSENCE, 0, 0)).toBe(true);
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
    it('fits a 15-by-10 pen inside the courtyard across from the metal blocks', () => {
        const perimeter = CAPITAL_PEN_OBJECTS.filter(o => o.type !== 'hay_bale');
        const { minX, maxX, minZ, maxZ } = CAPITAL_PEN_BOUNDS;
        expect(maxX - minX + 1).toBe(15);
        expect(maxZ - minZ + 1).toBe(10);
        // Keep a clear north aisle to the rear door and pull the south edge back.
        expect(minZ - (CAPITAL.z - 7)).toBeGreaterThanOrEqual(3);
        expect((CAPITAL.z + 20) - maxZ).toBeGreaterThanOrEqual(15);
        expect(maxX).toBeLessThanOrEqual(CAPITAL.x - 2);
        expect(perimeter.filter(o => o.type === 'fence')).toHaveLength(45);
        expect(perimeter.filter(o => o.type === 'fence_gate')).toEqual([
            expect.objectContaining({ x: maxX, z: CAPITAL_HORSE_PEN.z, rotation: Math.PI / 2 })
        ]);
        expect(new Set(perimeter.map(o => `${o.x},${o.z}`)).size).toBe(46);
        for (const piece of perimeter) {
            expect(piece.x).toBeGreaterThan(CAPITAL.x - 18);
            expect(piece.x).toBeLessThan(CAPITAL.x);
            expect(piece.z).toBeGreaterThan(CAPITAL.z - 7);
            expect(piece.z).toBeLessThan(CAPITAL.z + 15);
            expect(piece.x === minX || piece.x === maxX || piece.z === minZ || piece.z === maxZ).toBe(true);
            expect(CAPITAL_WALLS.some(w => Math.abs(piece.x - (w.minX + .5)) < 1 &&
                Math.abs(piece.z - (w.minZ + .5)) < 1)).toBe(false);
            expect(capitalTerrainHeight(piece.x, piece.z, 20)).toBe(piece.y);
        }
        for (const metal of CAPITAL_METALS) {
            expect(metal.x).toBeGreaterThan(CAPITAL.x);
            expect(metal.z).toBeGreaterThanOrEqual(minZ);
            expect(metal.z).toBeLessThan(maxZ);
        }
        const hay = CAPITAL_PEN_OBJECTS.filter(o => o.type === 'hay_bale');
        expect(hay).toHaveLength(4);
        for (const bale of hay) {
            expect(bale.x).toBeGreaterThan(minX);
            expect(bale.x).toBeLessThan(maxX);
            expect(bale.z).toBeGreaterThan(minZ);
            expect(bale.z).toBeLessThan(maxZ);
            if (bale.supportId) {
                const support = hay.find(o => o.id === bale.supportId)!;
                expect([support.x, support.z]).toEqual([bale.x, bale.z]);
                expect(bale.y - support.y).toBeCloseTo(.76);
            }
        }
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

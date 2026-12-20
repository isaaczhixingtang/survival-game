/** Stable world-space blueprint: north is the rear, south is the main entrance. */
export const CAPITAL = { x: -3480, z: 3930, baseY: 3, wallHeight: 5, radius: 110, oceanRadius: 850, blendRadius: 1100 } as const;
export type CapitalBox = { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };
export const capitalDistance = (x: number, z: number) => Math.hypot(x - CAPITAL.x, z - CAPITAL.z);
const smooth = (t: number) => t * t * (3 - 2 * t);
export function capitalTerrainHeight(x: number, z: number, original: number): number {
    const d = capitalDistance(x, z);
    if (d >= CAPITAL.blendRadius) return original;
    if (d > CAPITAL.oceanRadius) return -8 + (original + 8) * smooth((d - CAPITAL.oceanRadius) / (CAPITAL.blendRadius - CAPITAL.oceanRadius));
    if (d >= CAPITAL.radius) return -8;
    if (d <= 45) return CAPITAL.baseY;
    const shore = 101 + Math.sin(Math.atan2(z - CAPITAL.z, x - CAPITAL.x) * 5) * 4;
    return CAPITAL.baseY - 11 * smooth(Math.min(1, (d - 45) / (shore - 45)));
}
const roofBottom = CAPITAL.baseY + CAPITAL.wallHeight;
export const CAPITAL_ROOF_Y = roofBottom + .5;
export const CAPITAL_UPPER_WALL_Y = CAPITAL_ROOF_Y + CAPITAL.wallHeight;
type Cell = { x: number; z: number };
const cellKey = (x: number, z: number) => `${x},${z}`;
const columns = new Map<string, { x: number; z: number; bottom: number; top: number }>();
function column(x: number, z: number, bottom = 0, top = roofBottom) {
    columns.set(cellKey(x, z), { x, z, bottom, top });
}
for (let x = -18; x <= 18; x++) column(x, -20);
for (let z = -19; z <= 15; z++) { column(-18, z); column(18, z); }
for (let x = -14; x <= 14; x++) column(x, 20, Math.abs(x) <= 2 ? 3 : 0);
const upperWallCells = new Map<string, Cell>(columns);
// Rear room doorway is left of centre, as in the reference.
for (let x = -17; x <= 17; x++) column(x, -7, x >= -11 && x <= -9 ? 3 : 0);
for (const side of [-1, 1]) {
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
        const r = Math.hypot(dx, dz);
        if (r < 3.3 || r > 4.5) continue;
        const x = side * 18 + dx, z = 20 + dz;
        upperWallCells.set(cellKey(x, z), { x, z });
        // Wide north/inward opening from each tower into the courtyard.
        if (dz <= -2 && dx * side <= -1) continue;
        column(x, z, 0, CAPITAL_ROOF_Y);
    }
}
const cellBox = (p: Cell, minY: number, maxY: number): CapitalBox => ({
    minX: CAPITAL.x + p.x - .5, maxX: CAPITAL.x + p.x + .5,
    minZ: CAPITAL.z + p.z - .5, maxZ: CAPITAL.z + p.z + .5,
    minY, maxY
});
export const CAPITAL_WALLS = [...columns.values()].map(p => cellBox(p, CAPITAL.baseY + p.bottom, p.top));
export const CAPITAL_UPPER_WALLS = [...upperWallCells.values()].map(p => cellBox(p, CAPITAL_ROOF_Y, CAPITAL_UPPER_WALL_Y));
export const CAPITAL_MAIN_LADDER = {
    x: CAPITAL.x + 17.25, z: CAPITAL.z - 5, rotation: Math.PI / 2,
    bottom: CAPITAL.baseY, top: CAPITAL_ROOF_Y
};
export const CAPITAL_ROOF_HATCH = {
    minX: CAPITAL_MAIN_LADDER.x - 1.25, maxX: CAPITAL.x + 17.5,
    minZ: CAPITAL_MAIN_LADDER.z - 1.25, maxZ: CAPITAL_MAIN_LADDER.z + 1.25
};
const hatch = CAPITAL_ROOF_HATCH;
const westEdge = CAPITAL.x - 18.5;
const eastEdge = CAPITAL.x + 18.5;
const towerStart = CAPITAL.z + 15.5;
function roof(minX: number, maxX: number, minZ: number, maxZ: number): CapitalBox {
    return { minX, maxX, minZ, maxZ, minY: roofBottom, maxY: CAPITAL_ROOF_Y };
}
export const CAPITAL_ROOF = [
    roof(westEdge, eastEdge, CAPITAL.z - 20.5, hatch.minZ),
    roof(westEdge, hatch.minX, hatch.minZ, hatch.maxZ),
    roof(hatch.maxX, eastEdge, hatch.minZ, hatch.maxZ),
    roof(westEdge, eastEdge, hatch.maxZ, towerStart),
    // End above the front entrance, between the two tower footprints.
    roof(CAPITAL.x - 13.5, CAPITAL.x + 13.5, towerStart, CAPITAL.z + 20.5)
];

const adjacentCells = ({ x, z }: Cell): Cell[] => [
    { x: x - 1, z }, { x: x + 1, z }, { x, z: z - 1 }, { x, z: z + 1 }
];
const upperInterior: Cell[] = [{ x: 0, z: 0 }];
const visited = new Set([cellKey(0, 0)]);
// Side-connected cells of the courtyard. The complete tower rings separate their
// shafts from this deck, so the original tower ladders remain usable from below.
for (const cell of upperInterior) {
    for (const next of adjacentCells(cell)) {
        const key = cellKey(next.x, next.z);
        if (visited.has(key) || upperWallCells.has(key)) continue;
        if (Math.abs(next.x) > 22 || next.z < -20 || next.z > 24) continue;
        visited.add(key);
        upperInterior.push(next);
    }
}

export const CAPITAL_DECK_EXTENSION = [...upperInterior, ...upperWallCells.values()]
    .filter(({ x, z }) => z >= 16 && !CAPITAL_ROOF.some(box =>
        CAPITAL.x + x > box.minX && CAPITAL.x + x < box.maxX &&
        CAPITAL.z + z > box.minZ && CAPITAL.z + z < box.maxZ))
    // Lower tower columns already reach the deck elevation.
    .filter(({ x, z }) => columns.get(cellKey(x, z))?.top !== CAPITAL_ROOF_Y)
    .map(cell => cellBox(cell, roofBottom, CAPITAL_ROOF_Y));

const isHatchLanding = ({ x, z }: Cell) => x >= 14 && z >= -8 && z <= -2;
const gardenCells = upperInterior.filter(cell => !isHatchLanding(cell));
const isGrass = (cell: Cell) => adjacentCells(cell).some(({ x, z }) => upperWallCells.has(cellKey(x, z)));
export const CAPITAL_QUANTOM_GRASS = gardenCells.filter(isGrass)
    .sort((a, b) => a.z - b.z || a.x - b.x)
    .map(cell => cellBox(cell, CAPITAL_ROOF_Y, CAPITAL_ROOF_Y + .14));

// Combine contiguous liquid tiles by row. The shader uses continuous world coordinates across seams.
const essenceRows = new Map<number, number[]>();
for (const cell of gardenCells) {
    if (isGrass(cell)) continue;
    const row = essenceRows.get(cell.z) ?? [];
    row.push(cell.x);
    essenceRows.set(cell.z, row);
}
export const CAPITAL_ELEMENTIUM_ESSENCE: CapitalBox[] = [];
for (const [z, row] of essenceRows) {
    row.sort((a, b) => a - b);
    for (let i = 0; i < row.length; i++) {
        const first = row[i];
        while (i + 1 < row.length && row[i + 1] === row[i] + 1) i++;
        const box = cellBox({ x: first, z }, CAPITAL_ROOF_Y, CAPITAL_ROOF_Y + .055);
        box.maxX = CAPITAL.x + row[i] + .5;
        CAPITAL_ELEMENTIUM_ESSENCE.push(box);
    }
}
export const CAPITAL_THIRD_FLOOR_Y = CAPITAL_UPPER_WALL_Y + .5;
const thirdWallTop = CAPITAL_THIRD_FLOOR_Y + 3;
export const CAPITAL_THIRD_ROOF_Y = thirdWallTop + .5;
export const CAPITAL_THIRD_OPENING = {
    minX: CAPITAL.x - 7.5, maxX: CAPITAL.x + 7.5,
    minZ: CAPITAL.z - 7.5, maxZ: CAPITAL.z + 7.5
};
export const CAPITAL_THIRD_LADDER = {
    x: CAPITAL.x + 17.25, z: CAPITAL.z + 11, rotation: Math.PI / 2,
    bottom: CAPITAL_ROOF_Y, top: CAPITAL_THIRD_FLOOR_Y
};
export const CAPITAL_THIRD_HATCH = {
    minX: CAPITAL.x + 15.5, maxX: CAPITAL.x + 17.5,
    minZ: CAPITAL_THIRD_LADDER.z - 1.5, maxZ: CAPITAL_THIRD_LADDER.z + 1.5
};

// Follow the courtyard and its outer wall, including the turns around the open tower shafts.
const thirdPerimeter = [...upperWallCells.values()].filter(({ x, z }) =>
    [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => visited.has(cellKey(x + dx, z + dz)))));
const thirdFootprint = [...upperInterior, ...thirdPerimeter];
function thirdSlabs(minY: number, maxY: number, openings: (typeof CAPITAL_THIRD_OPENING)[]) {
    const rows = new Map<number, number[]>();
    for (const { x, z } of thirdFootprint) {
        const worldX = CAPITAL.x + x, worldZ = CAPITAL.z + z;
        if (openings.some(b => worldX > b.minX && worldX < b.maxX && worldZ > b.minZ && worldZ < b.maxZ)) continue;
        const row = rows.get(z) ?? [];
        row.push(x);
        rows.set(z, row);
    }

    // Combine neighboring tiles into continuous slabs for rendering and collision.
    const slabs: CapitalBox[] = [];
    let previousRuns = new Map<string, CapitalBox>();
    for (const [z, row] of [...rows].sort(([a], [b]) => a - b)) {
        const runs = new Map<string, CapitalBox>();
        row.sort((a, b) => a - b);
        for (let i = 0; i < row.length; i++) {
            const first = row[i];
            while (i + 1 < row.length && row[i + 1] === row[i] + 1) i++;
            const key = cellKey(first, row[i]);
            let box = previousRuns.get(key);
            if (box?.maxZ === CAPITAL.z + z - .5) {
                box.maxZ++;
            } else {
                box = cellBox({ x: first, z }, minY, maxY);
                box.maxX = CAPITAL.x + row[i] + .5;
                slabs.push(box);
            }
            runs.set(key, box);
        }
        previousRuns = runs;
    }
    return slabs;
}
export const CAPITAL_THIRD_FLOOR = thirdSlabs(CAPITAL_UPPER_WALL_Y, CAPITAL_THIRD_FLOOR_Y, [CAPITAL_THIRD_OPENING, CAPITAL_THIRD_HATCH]);
export const CAPITAL_THIRD_ROOF = thirdSlabs(thirdWallTop, CAPITAL_THIRD_ROOF_Y, [CAPITAL_THIRD_OPENING]);
export const CAPITAL_THIRD_PILLARS = [-10, 10].flatMap(x =>
    [-12, 0, 12].map(z => cellBox({ x, z }, CAPITAL_THIRD_FLOOR_Y, thirdWallTop)));
export const CAPITAL_THIRD_WALLS = thirdPerimeter.map(cell =>
    cellBox(cell, CAPITAL_THIRD_FLOOR_Y, thirdWallTop));
export const CAPITAL_THIRD_TORCHES = [
    ...[-1, 1].flatMap(side => [-12, -6, 0, 6, 12].map(x => ({ x, z: side * 20, normal: { x: 0, y: 0, z: -side } }))),
    ...[-1, 1].flatMap(side => [-15, -9, -3, 3, 9, 15].map(z => ({ x: side * 18, z, normal: { x: -side, y: 0, z: 0 } })))
].map(({ x, z, normal }) => ({
    x: CAPITAL.x + x + normal.x * .52, y: CAPITAL_THIRD_FLOOR_Y + 1.7,
    z: CAPITAL.z + z + normal.z * .52, normal
}));

export const CAPITAL_SOLIDS = [
    ...CAPITAL_WALLS, ...CAPITAL_ROOF, ...CAPITAL_DECK_EXTENSION, ...CAPITAL_UPPER_WALLS,
    ...CAPITAL_THIRD_FLOOR, ...CAPITAL_THIRD_PILLARS, ...CAPITAL_THIRD_WALLS, ...CAPITAL_THIRD_ROOF
];
export const CAPITAL_LADDERS = [
    CAPITAL_MAIN_LADDER,
    ...[-1, 1].map(side => ({
        x: CAPITAL.x + side * 21.25, z: CAPITAL.z + 20, rotation: Math.PI / 2,
        bottom: CAPITAL.baseY, top: CAPITAL_ROOF_Y
    })),
    CAPITAL_THIRD_LADDER
];
export const CAPITAL_LADDER_HATCHES = new Map([
    [CAPITAL_MAIN_LADDER, CAPITAL_ROOF_HATCH],
    [CAPITAL_THIRD_LADDER, CAPITAL_THIRD_HATCH]
]);
export const CAPITAL_TREES = Array.from({ length: 64 }, (_, i) => {
    const angle = i * 2.399963229728653;
    const radius = 49 + ((i * 17) % 33);
    return { x: CAPITAL.x + Math.cos(angle) * radius, z: CAPITAL.z + Math.sin(angle) * radius };
});
export const CAPITAL_GUARDS = [-1, 1].map((side, i) => ({ id: `capital_guard_${i + 1}`, x: CAPITAL.x + side * 6, z: CAPITAL.z + 24, levelY: undefined }));
export const CAPITAL_ENTRANCE_BANNERS = [-4, 4].map(x => ({
    x: CAPITAL.x + x, y: CAPITAL.baseY + .9, z: CAPITAL.z + 20.56
}));
export const CAPITAL_OBJECTS: { id: string; type: string; x: number; z: number; rotation: number }[] = [];
function object(type: string, x: number, z: number, suffix: string, rotation = 0) {
    CAPITAL_OBJECTS.push({ id: `capital_${suffix}`, type, x: CAPITAL.x + x, z: CAPITAL.z + z, rotation });
}
object('crafting_bench', -15, -18.5, 'bench');
object('furnace', -12.5, -18.5, 'furnace');
object('chest', -6, -18.5, 'chest_west'); object('chest', 4, -18.5, 'chest_east');
for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) object('bed', 11 + i * 2.2, -17.8 + row * 7, `bed_${row}_${i}`);
// Keep the original bed IDs and positions stable for existing worlds.
for (let row = 0; row < 2; row++) for (let i = 3; i < 8; i++) object('bed', 11 - (i - 2) * 1.1, -17.8 + row * 7, `bed_${row}_${i}`);
// Fill the original gaps and extend each row beside its rightmost bed.
for (let row = 0; row < 2; row++) [12.1, 14.3, 16.5].forEach((x, i) => object('bed', x, -17.8 + row * 7, `bed_${row}_${8 + i}`));
// Two matching rows, evenly spaced between the original rows.
for (let row = 0; row < 2; row++) for (let i = 0; i < 11; i++) {
    object('bed', 5.5 + i * 1.1, -17.8 + (row + 1) * 7 / 3, `bed_middle_${row}_${i}`);
}
// The entrance faces south, so east (+X) is on the right as players walk in.
export const CAPITAL_METALS = [
    ...Array.from({ length: 3 }, (_, i) => ({ type: 'gold_block', suffix: `gold_${i}`, x: 16, z: -4 + i })),
    ...Array.from({ length: 7 }, (_, i) => ({ type: 'iron_block', suffix: `iron_${i}`, x: 15 - i % 2, z: -4 + Math.floor(i / 2) }))
].map(({ type, suffix, x, z }) => {
    object(type, x, z, suffix);
    return { id: `capital_${suffix}`, type, x: CAPITAL.x + x, z: CAPITAL.z + z, legacyX: CAPITAL.x - x };
});

export const CAPITAL_HORSE_PEN = { x: CAPITAL.x - 14, z: CAPITAL.z + 2 };
export const CAPITAL_PREVIOUS_COURTYARD_PEN = { x: CAPITAL.x - 13, z: CAPITAL.z - 3 };
export const CAPITAL_LEGACY_HORSE_PEN = { x: CAPITAL.x - 26, z: CAPITAL.z + 23 };
const penEdges = { west: -3, east: 6, north: -2, south: 12 };
// The long side runs east-west, with the gate opening toward the courtyard aisle.
export const capitalPenPoint = (across: number, along: number) => ({
    x: CAPITAL_HORSE_PEN.x + along, z: CAPITAL_HORSE_PEN.z - across
});
export const CAPITAL_PEN_BOUNDS = {
    minX: capitalPenPoint(0, penEdges.north).x, maxX: capitalPenPoint(0, penEdges.south).x,
    minZ: capitalPenPoint(penEdges.east, 0).z, maxZ: capitalPenPoint(penEdges.west, 0).z
};
const hayAlong = -1.18;
export const CAPITAL_PEN_FEEDERS = [
    { id: 'capital_pen_hay_0', across: 0, along: hayAlong, ...capitalPenPoint(0, hayAlong) },
    { id: 'capital_pen_hay_east_0', across: 4, along: hayAlong, ...capitalPenPoint(4, hayAlong) }
];

type PenObject = {
    id: string; type: string; x: number; y: number; z: number; rotation: number;
    expandedLocation: { x: number; z: number }; previous?: { x: number; z: number }; supportId?: string;
};
const previousFenceSlots = new Map<string, { x: number; z: number }>();
for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
    if (Math.max(Math.abs(x), Math.abs(z)) !== 2) continue;
    const newX = x === -2 ? penEdges.west : x === 2 ? penEdges.east : x;
    const newZ = z === 2 ? penEdges.south : z;
    previousFenceSlots.set(`${newX},${newZ}`, { x, z });
}

export const CAPITAL_PEN_OBJECTS: PenObject[] = [];
for (let z = penEdges.north; z <= penEdges.south; z++) for (let x = penEdges.west; x <= penEdges.east; x++) {
    if (x !== penEdges.west && x !== penEdges.east && z !== penEdges.north && z !== penEdges.south) continue;
    const gate = x === 0 && z === penEdges.south;
    const old = previousFenceSlots.get(`${x},${z}`);
    const id = old ? `capital_pen_fence_${old.x}_${old.z}` : `capital_pen_extension_${x}_${z}`;
    CAPITAL_PEN_OBJECTS.push({
        id: gate ? 'capital_pen_gate' : id,
        type: gate ? 'fence_gate' : 'fence',
        ...capitalPenPoint(x, z), y: CAPITAL.baseY, rotation: gate ? Math.PI / 2 : 0,
        expandedLocation: { x: CAPITAL_PREVIOUS_COURTYARD_PEN.x + x, z: CAPITAL_PREVIOUS_COURTYARD_PEN.z + z },
        previous: old && { x: CAPITAL_PREVIOUS_COURTYARD_PEN.x + old.x, z: CAPITAL_PREVIOUS_COURTYARD_PEN.z + old.z }
    });
}
for (const feeder of CAPITAL_PEN_FEEDERS) {
    const expandedLocation = { x: CAPITAL_PREVIOUS_COURTYARD_PEN.x + feeder.across, z: CAPITAL_PREVIOUS_COURTYARD_PEN.z + feeder.along };
    for (const [index, height] of [0, .76].entries()) {
        CAPITAL_PEN_OBJECTS.push({
            id: index === 0 ? feeder.id : feeder.id.replace(/0$/, '1'),
            type: 'hay_bale', x: feeder.x, y: CAPITAL.baseY + height, z: feeder.z, rotation: Math.PI,
            expandedLocation, previous: feeder.across === 0 ? expandedLocation : undefined,
            supportId: index === 1 ? feeder.id : undefined
        });
    }
}

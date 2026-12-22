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
const towerCells = new Map<string, Cell>();
const towerSides = [-1, 1];
const towerCenters = towerSides.map(side => ({ side, x: CAPITAL.x + side * 18, z: CAPITAL.z + 20 }));
const isTowerDoor = ({ x, z }: Cell) => towerSides.some(side => (18 - side * x) >= 3 &&
    (18 - side * x) <= 4 && (z === 18 || z === 19));
// Rear room doorway is left of centre, as in the reference.
for (let x = -17; x <= 17; x++) column(x, -7, x >= -11 && x <= -9 ? 3 : 0);
for (const side of towerSides) {
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
        const r = Math.hypot(dx, dz);
        if (r < 3.3 || r > 4.5) continue;
        const x = side * 18 + dx, z = 20 + dz;
        const cell = { x, z };
        towerCells.set(cellKey(x, z), cell);
        upperWallCells.set(cellKey(x, z), cell);
        // Wide north/inward opening from each tower into the courtyard.
        if (isTowerDoor(cell) || (dz <= -2 && dx * side <= -1)) continue;
        column(x, z, 0, CAPITAL_ROOF_Y);
    }
}
const cellBox = (p: Cell, minY: number, maxY: number): CapitalBox => ({
    minX: CAPITAL.x + p.x - .5, maxX: CAPITAL.x + p.x + .5,
    minZ: CAPITAL.z + p.z - .5, maxZ: CAPITAL.z + p.z + .5,
    minY, maxY
});
export const CAPITAL_WALLS = [...columns.values()].map(p => cellBox(p, CAPITAL.baseY + p.bottom, p.top));
export const CAPITAL_UPPER_WALLS = [...upperWallCells.values()]
    .filter(p => !towerCells.has(cellKey(p.x, p.z)))
    .map(p => cellBox(p, CAPITAL_ROOF_Y, CAPITAL_UPPER_WALL_Y));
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
// Treat the tower rings as closed when tracing the courtyard deck. Dedicated
// landings cross the doorways without filling the stair shafts.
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
export const CAPITAL_FOURTH_FLOOR_Y = CAPITAL_THIRD_ROOF_Y;
const fourthWallTop = CAPITAL_FOURTH_FLOOR_Y + 3;
export const CAPITAL_FOURTH_ROOF_Y = fourthWallTop + .5;
export const CAPITAL_TOWER_TOP_Y = CAPITAL_FOURTH_ROOF_Y + 4;
export const CAPITAL_TOWER_ROOF_SIDES = 24;
export const CAPITAL_TOWER_ROOFS = towerCenters.map(({ x, z }) => ({
    x, z, baseY: CAPITAL_TOWER_TOP_Y, radius: 5.25, height: 6.75
}));

type TowerRoof = typeof CAPITAL_TOWER_ROOFS[number];
const roofEdgeAngle = 2 * Math.PI / CAPITAL_TOWER_ROOF_SIDES;
const roofApothem = Math.cos(roofEdgeAngle / 2);

// Find the highest cross-section of the same polygon used by ConeGeometry
// that touches the player's horizontal collision circle.
export function capitalTowerRoofSurface(roof: TowerRoof, x: number, z: number, playerRadius = .4) {
    const dx = x - roof.x, dz = z - roof.z;
    const distance = Math.hypot(dx, dz);
    if (distance > roof.radius + playerRadius) return;
    const sector = Math.atan2(dx, dz) / roofEdgeAngle;
    const normal = (Math.floor(sector) + .5) * roofEdgeAngle;
    const alongNormal = dx * Math.sin(normal) + dz * Math.cos(normal);
    const alongEdge = Math.abs(dx * Math.cos(normal) - dz * Math.sin(normal));
    const halfEdge = Math.sin(roofEdgeAngle / 2);
    const overlaps = (radius: number) => Math.hypot(
        Math.max(0, alongNormal - radius * roofApothem),
        Math.max(0, alongEdge - radius * halfEdge)
    ) <= playerRadius;
    if (!overlaps(roof.radius)) return;
    if (distance <= playerRadius) return roof.baseY + roof.height;
    let low = 0, high = roof.radius;
    for (let i = 0; i < 16; i++) {
        const middle = (low + high) / 2;
        if (overlaps(middle)) high = middle;
        else low = middle;
    }
    return roof.baseY + roof.height * (1 - high / roof.radius);
}
export const CAPITAL_THIRD_OPENING = {
    minX: CAPITAL.x - 9, maxX: CAPITAL.x + 9,
    minZ: CAPITAL.z - 9, maxZ: CAPITAL.z + 9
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
const upperPerimeter = [...upperWallCells.values()].filter(({ x, z }) =>
    [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => visited.has(cellKey(x + dx, z + dz)))));
const upperFootprint = [...upperInterior, ...upperPerimeter];

type Footprint = Omit<CapitalBox, 'minY' | 'maxY'>;
function cutOpening(box: CapitalBox, opening: Footprint): CapitalBox[] {
    const minX = Math.max(box.minX, opening.minX), maxX = Math.min(box.maxX, opening.maxX);
    const minZ = Math.max(box.minZ, opening.minZ), maxZ = Math.min(box.maxZ, opening.maxZ);
    if (minX >= maxX || minZ >= maxZ) return [box];
    return [
        { ...box, maxZ: minZ }, { ...box, minZ: maxZ },
        { ...box, maxX: minX, minZ, maxZ }, { ...box, minX: maxX, minZ, maxZ }
    ].filter(piece => piece.minX < piece.maxX && piece.minZ < piece.maxZ);
}

function upperSlabs(minY: number, maxY: number, openings: Footprint[]) {
    const rows = new Map<number, number[]>();
    for (const { x, z } of upperFootprint) {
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
    return openings.reduce((pieces, opening) => pieces.flatMap(box => cutOpening(box, opening)), slabs);
}
export const CAPITAL_THIRD_FLOOR = upperSlabs(CAPITAL_UPPER_WALL_Y, CAPITAL_THIRD_FLOOR_Y, [CAPITAL_THIRD_OPENING, CAPITAL_THIRD_HATCH]);
// The former third-floor roof is also the fourth-floor deck.
export const CAPITAL_THIRD_ROOF = upperSlabs(thirdWallTop, CAPITAL_FOURTH_FLOOR_Y, [CAPITAL_THIRD_OPENING]);
export const CAPITAL_FOURTH_ROOF = upperSlabs(fourthWallTop, CAPITAL_FOURTH_ROOF_Y, []);
const upperPillars = (floor: number, top: number) => [-10, 10].flatMap(x =>
    [-12, 0, 12].map(z => cellBox({ x, z }, floor, top)));
const upperWalls = (floor: number, top: number) => upperPerimeter
    .filter(cell => !towerCells.has(cellKey(cell.x, cell.z)))
    .map(cell => cellBox(cell, floor, top));
const upperTorches = (floor: number) => [
    ...[-1, 1].flatMap(side => [-12, -6, 0, 6, 12].map(x => ({ x, z: side * 20, normal: { x: 0, y: 0, z: -side } }))),
    ...[-1, 1].flatMap(side => [-15, -9, -3, 3, 9, 15].map(z => ({ x: side * 18, z, normal: { x: -side, y: 0, z: 0 } })))
].map(({ x, z, normal }) => ({
    x: CAPITAL.x + x + normal.x * .52, y: floor + 1.7,
    z: CAPITAL.z + z + normal.z * .52, normal
}));
export const CAPITAL_THIRD_PILLARS = upperPillars(CAPITAL_THIRD_FLOOR_Y, thirdWallTop);
export const CAPITAL_THIRD_WALLS = upperWalls(CAPITAL_THIRD_FLOOR_Y, thirdWallTop);
export const CAPITAL_THIRD_TORCHES = upperTorches(CAPITAL_THIRD_FLOOR_Y);
export const CAPITAL_FOURTH_PILLARS = upperPillars(CAPITAL_FOURTH_FLOOR_Y, fourthWallTop);
export const CAPITAL_FOURTH_WALLS = upperWalls(CAPITAL_FOURTH_FLOOR_Y, fourthWallTop);
export const CAPITAL_FOURTH_TORCHES = upperTorches(CAPITAL_FOURTH_FLOOR_Y);

const towerDecks = [CAPITAL_ROOF_Y, CAPITAL_THIRD_FLOOR_Y, CAPITAL_FOURTH_FLOOR_Y];
export const CAPITAL_TOWER_TORCHES = towerCenters.flatMap(({ x, z }) =>
    [CAPITAL.baseY, CAPITAL_ROOF_Y, CAPITAL_THIRD_FLOOR_Y].map(floor =>
        ({ x, y: floor + 2.2, z: z + 3.48, normal: { x: 0, y: 0, z: -1 } })));
const towerDeckCaps = [CAPITAL_THIRD_FLOOR, CAPITAL_THIRD_ROOF, CAPITAL_FOURTH_ROOF];
export const CAPITAL_TOWER_WALLS = [...towerCells.values()].flatMap(cell =>
    towerDecks.map((floor, index) => {
        const top = towerDecks[index + 1] ?? CAPITAL_FOURTH_ROOF_Y;
        const wall = cellBox(cell, floor + (isTowerDoor(cell) ? 2.5 : 0), top);
        // Where a deck caps the full wall cell, the deck owns that brick course.
        const cap = towerDeckCaps[index].find(box => box.maxY === top &&
            box.minX <= wall.minX && box.maxX >= wall.maxX &&
            box.minZ <= wall.minZ && box.maxZ >= wall.maxZ);
        if (cap) wall.maxY = cap.minY;
        return wall;
    }).concat(cellBox(cell, CAPITAL_FOURTH_ROOF_Y, CAPITAL_TOWER_TOP_Y)));

// One turn per story keeps the landings on the courtyard side and gives the
// player a full story of headroom above each tread. Both towers mirror the turn.
const inner = .95;
const outer = 2.45;
const treadDepth = .375;
const treads: Footprint[] = [];
for (const [cos, sin] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const turn = (u: number, v: number) => [cos * u - sin * v, sin * u + cos * v];
    for (let step = 0; step < 4; step++) {
        const from = -inner + step * 2 * inner / 3;
        const to = step === 3 ? outer : -inner + (step + 1) * 2 * inner / 3;
        const [u1, v1] = turn(inner, from);
        const [u2, v2] = turn(outer, to);
        treads.push({ minX: Math.min(u1, u2), maxX: Math.max(u1, u2), minZ: Math.min(v1, v2), maxZ: Math.max(v1, v2) });
    }
}
function towerBox(tower: typeof towerCenters[number], footprint: Footprint, minY: number, maxY: number): CapitalBox {
    const x1 = tower.x - tower.side * footprint.minX, x2 = tower.x - tower.side * footprint.maxX;
    return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2),
        minZ: tower.z + footprint.minZ, maxZ: tower.z + footprint.maxZ, minY, maxY };
}
export const CAPITAL_TOWER_STAIRS = towerCenters.flatMap(tower => towerDecks.flatMap((top, floor) => {
    const bottom = towerDecks[floor - 1] ?? CAPITAL.baseY;
    return treads.map((tread, i) => {
        const y = bottom + (top - bottom) * (i + 1) / treads.length;
        return towerBox(tower, tread, y - treadDepth, y);
    });
}));
export const CAPITAL_TOWER_LANDINGS = towerCenters.flatMap(tower => towerDecks.flatMap((y, floor) => {
    const bridge = towerBox(tower, { minX: outer, maxX: 4.6, minZ: -outer, maxZ: -inner }, y - .5, y);
    const deck = [[...CAPITAL_ROOF, ...CAPITAL_DECK_EXTENSION], CAPITAL_THIRD_FLOOR, CAPITAL_THIRD_ROOF][floor];
    return deck.reduce((pieces, slab) => pieces.flatMap(box => cutOpening(box, slab)), [bridge]);
}));
export const CAPITAL_TOWER_POSTS = towerCenters.map(tower => towerBox(tower,
    { minX: -inner, maxX: inner, minZ: -inner, maxZ: inner }, CAPITAL.baseY, CAPITAL_FOURTH_FLOOR_Y));

export const CAPITAL_SOLIDS = [
    ...CAPITAL_WALLS, ...CAPITAL_ROOF, ...CAPITAL_DECK_EXTENSION, ...CAPITAL_UPPER_WALLS,
    ...CAPITAL_THIRD_FLOOR, ...CAPITAL_THIRD_PILLARS, ...CAPITAL_THIRD_WALLS, ...CAPITAL_THIRD_ROOF,
    ...CAPITAL_FOURTH_PILLARS, ...CAPITAL_FOURTH_WALLS, ...CAPITAL_FOURTH_ROOF,
    ...CAPITAL_TOWER_STAIRS, ...CAPITAL_TOWER_LANDINGS, ...CAPITAL_TOWER_POSTS, ...CAPITAL_TOWER_WALLS
];
export function capitalPlayerOverlaps(box: CapitalBox, x: number, z: number) {
    const dx = Math.max(box.minX - x, 0, x - box.maxX);
    const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
    return dx * dx + dz * dz < .4 ** 2;
}

export function capitalStairStepY(x: number, eyeY: number, z: number, treads = CAPITAL_TOWER_STAIRS, solids = CAPITAL_SOLIDS) {
    let next = eyeY;
    for (const tread of treads) {
        const top = tread.maxY + 1.6;
        if (top > next && top - eyeY <= .4 && capitalPlayerOverlaps(tread, x, z)) next = top;
    }
    // Only step if there is room to raise the player's head.
    if (next > eyeY && solids.some(box => box.minY >= eyeY + .2 &&
        box.minY < next + .2 && capitalPlayerOverlaps(box, x, z))) return eyeY;
    return next;
}

export function capitalStairDropY(x: number, eyeY: number, z: number, solids = CAPITAL_SOLIDS) {
    // Look for support only at the staircases. A larger drop stays a fall.
    if (!towerCenters.some(tower => Math.abs(x - tower.x) < 4.5 && Math.abs(z - tower.z) < 3)) return eyeY;
    let support = -Infinity;
    for (const box of solids) {
        const top = box.maxY + 1.6;
        if (top <= eyeY && eyeY - top <= .4 && top > support && capitalPlayerOverlaps(box, x, z)) support = top;
    }
    if (eyeY - (CAPITAL.baseY + 1.6) <= .4) support = Math.max(support, CAPITAL.baseY + 1.6);
    return Number.isFinite(support) ? support : eyeY;
}

export const CAPITAL_LADDERS = [CAPITAL_MAIN_LADDER, CAPITAL_THIRD_LADDER];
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

/** Stone slabs fill the wall interior and preserve the ladder openings. */
export const STRONGHOLD_STONE_SLABS = [
    [512, 528, 922, 938, 0],
    [513, 525, 923, 937, 4], [525, 527, 923, 929, 4], [525, 527, 931, 937, 4],
    [515, 527, 923, 937, 8], [513, 515, 923, 929, 8], [513, 515, 931, 937, 8],
    [513, 527, 925, 937, 12], [513, 519, 923, 925, 12], [521, 527, 923, 925, 12],
];

export function strongholdRemainsFloor(x: number, z: number, y: number, base: number, terrain: number) {
    let floor = terrain;
    for (const [minX, maxX, minZ, maxZ, height] of STRONGHOLD_STONE_SLABS) {
        const top = base + height;
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && y >= top - 0.25) floor = Math.max(floor, top);
    }
    return floor;
}

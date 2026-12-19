/** Stronghold slab footprints, matching the building's floor and ladder openings. */
const slabs = [
    [512, 528, 922, 938, 0],
    [512, 525, 922, 938, 4], [525, 527, 922, 929, 4], [525, 527, 931, 938, 4],
    [515, 528, 922, 938, 8], [513, 515, 922, 929, 8], [513, 515, 931, 938, 8],
    [512, 528, 925, 938, 12], [512, 519, 922, 925, 12], [521, 528, 922, 925, 12],
];

export function strongholdRemainsFloor(x: number, z: number, y: number, base: number, terrain: number) {
    let floor = terrain;
    for (const [minX, maxX, minZ, maxZ, height] of slabs) {
        const top = base + height;
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && y >= top - 0.25) floor = Math.max(floor, top);
    }
    return floor;
}

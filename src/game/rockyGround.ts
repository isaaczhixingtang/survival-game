/** Rocky holes are centered on terrain vertices so even a single excavation is visible. */
export const ROCKY_HOLE_GRID = 2.5;
export const ROCKY_HOLE_RADIUS = 3.5;
export const ROCKY_HOLE_DEPTH = 0.8;

export function rockyHoleKey(x: number, z: number): string {
    return `${Math.round(x / ROCKY_HOLE_GRID) * ROCKY_HOLE_GRID},${Math.round(z / ROCKY_HOLE_GRID) * ROCKY_HOLE_GRID}`;
}

export function rockyHoleDepth(x: number, z: number, holes: Iterable<string>): number {
    let depth = 0;
    for (const key of holes) {
        const [hx, hz] = key.split(',').map(Number);
        if (!Number.isFinite(hx) || !Number.isFinite(hz)) continue;
        const distance = Math.hypot(x - hx, z - hz);
        if (distance < ROCKY_HOLE_RADIUS) {
            depth = Math.max(depth, ROCKY_HOLE_DEPTH * (1 + Math.cos(Math.PI * distance / ROCKY_HOLE_RADIUS)) / 2);
        }
    }
    return depth;
}

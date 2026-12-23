/** Rocky excavations are stored as grid coordinates plus an absolute layer count.
 * A legacy two-coordinate key represents one layer. */
export const ROCKY_HOLE_GRID = 2.5;
export const ROCKY_HOLE_RADIUS = 3.5;
export const ROCKY_HOLE_DEPTH = 0.8;
export const ROCKY_MIN_Y = -40;

export function rockyHoleKey(x: number, z: number): string {
    return `${Math.round(x / ROCKY_HOLE_GRID) * ROCKY_HOLE_GRID},${Math.round(z / ROCKY_HOLE_GRID) * ROCKY_HOLE_GRID}`;
}

export function rockyHoleLayers(key: string, holes: Iterable<string>): number {
    let layers = 0;
    for (const entry of holes) {
        const parts = entry.split(',');
        if (`${parts[0]},${parts[1]}` !== key) continue;
        const count = parts.length === 2 ? 1 : Number(parts[2]);
        if (parts.length <= 3 && Number.isInteger(count) && count > layers && count <= 100) layers = count;
    }
    return layers;
}

/** Deposits are deterministic, so peers and old saves discover the same seam. */
export function graniteDepositAt(x: number, z: number): boolean {
    const gx = Math.round(x / ROCKY_HOLE_GRID), gz = Math.round(z / ROCKY_HOLE_GRID);
    // Broad, irregular clusters with a guaranteed seam near the island centre.
    return Math.sin(gx * 0.42) + Math.cos(gz * 0.37) + Math.sin((gx + gz) * 0.19) > -0.15;
}

export function graniteLayer(baseY: number, layer: number, x: number, z: number): boolean {
    const first = Math.ceil((baseY + 30) / ROCKY_HOLE_DEPTH);
    return graniteDepositAt(x, z) && layer >= first && layer < first + 9;
}

export function rockyHoleDepth(x: number, z: number, holes: Iterable<string>): number {
    let depth = 0;
    for (const key of holes) {
        const parts = key.split(',');
        const [hx, hz] = parts.map(Number);
        const layers = parts.length === 2 ? 1 : Number(parts[2]);
        if (!Number.isFinite(hx) || !Number.isFinite(hz) || parts.length > 3 || !Number.isInteger(layers) || layers < 1 || layers > 100) continue;
        const distance = Math.hypot(x - hx, z - hz);
        if (distance < ROCKY_HOLE_RADIUS) {
            depth = Math.max(depth, layers * ROCKY_HOLE_DEPTH * (1 + Math.cos(Math.PI * distance / ROCKY_HOLE_RADIUS)) / 2);
        }
    }
    return depth;
}

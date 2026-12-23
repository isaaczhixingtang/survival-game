import { graniteLayer, ROCKY_HOLE_DEPTH, ROCKY_MIN_Y } from './rockyGround';

/** Remaining portion of the generated seam in one excavation column. */
export function remainingGranite(baseY: number, x: number, z: number, minedLayers: number) {
    const first = Math.max(1, Math.ceil((baseY + 30) / ROCKY_HOLE_DEPTH), minedLayers + 1);
    if (baseY - (first - 1) * ROCKY_HOLE_DEPTH <= ROCKY_MIN_Y || !graniteLayer(baseY, first, x, z)) return null;
    const last = Math.min(Math.ceil((baseY + 30) / ROCKY_HOLE_DEPTH) + 8, Math.ceil((baseY - ROCKY_MIN_Y) / ROCKY_HOLE_DEPTH));
    if (last < first) return null;
    return { y: baseY - (first + last - 1) * ROCKY_HOLE_DEPTH / 2, height: (last - first + 1) * ROCKY_HOLE_DEPTH };
}

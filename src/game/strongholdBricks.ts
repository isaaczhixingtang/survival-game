import * as THREE from 'three';
import type { CapitalBox } from './capitalStronghold';

export const BRICK_COLOR = 0xb45b43;
export const BRICK_SIZE = { widthX: .9, widthZ: .9, height: .45 };
const CELL = 4;
const EPSILON = 1e-7;
const cellKey = (x: number, z: number) => `${x},${z}`;

export type StrongholdBrick = CapitalBox & {
    id: string;
    type: 'brick_block';
    pos: THREE.Vector3;
    bounds: THREE.Box3;
    batch: THREE.InstancedMesh;
    index: number;
    hits?: number;
    lastHitTime?: number;
    mesh?: THREE.Mesh;
};

export function brickTiles(box: CapitalBox): CapitalBox[] {
    const tiles: CapitalBox[] = [];
    // Preserve the original volume, including cut pieces beside hatches and stairs.
    for (let y = box.minY; y < box.maxY - EPSILON; y += .5) {
        for (let z = box.minZ; z < box.maxZ - EPSILON; z += 1) {
            for (let x = box.minX; x < box.maxX - EPSILON; x += 1) {
                tiles.push({
                    minX: x, maxX: Math.min(x + 1, box.maxX),
                    minY: y, maxY: Math.min(y + .5, box.maxY),
                    minZ: z, maxZ: Math.min(z + 1, box.maxZ)
                });
            }
        }
    }
    return tiles;
}

export function createBrickMaterial() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#69342a';
    ctx.fillRect(0, 0, 64, 64);
    const face = ctx.createLinearGradient(0, 2, 0, 62);
    face.addColorStop(0, '#c87557');
    face.addColorStop(.08, '#b96048');
    face.addColorStop(.94, '#a64e39');
    face.addColorStop(1, '#863f32');
    ctx.fillStyle = face;
    ctx.fillRect(1, 2, 62, 60);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: .92 });
}

export function createStrongholdBricks() {
    const tiles = new Map<string, StrongholdBrick>();
    const removed = new Set<string>();
    const cells = new Map<string, StrongholdBrick[]>();
    const batches: THREE.InstancedMesh[] = [];
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const matrix = new THREE.Matrix4();
    let material: THREE.MeshStandardMaterial | undefined;

    function writeInstance(tile: StrongholdBrick, visible: boolean) {
        const { bounds, pos, batch, index } = tile;
        if (visible) {
            matrix.makeScale(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y, bounds.max.z - bounds.min.z);
            matrix.setPosition(pos.x, (bounds.min.y + bounds.max.y) / 2, pos.z);
        } else {
            matrix.makeScale(0, 0, 0);
        }
        batch.setMatrixAt(index, matrix);
        batch.instanceMatrix.needsUpdate = true;
    }

    function add(group: THREE.Group, structure: string, name: string, boxes: CapitalBox[]) {
        const parts = boxes.flatMap(brickTiles);
        const batch = new THREE.InstancedMesh(geometry, material ??= createBrickMaterial(), parts.length);
        batch.name = name;
        batch.castShadow = batch.receiveShadow = true;
        const tint = new THREE.Color();
        parts.forEach((part, index) => {
            const id = `${structure}:${name}:${index}`;
            const bounds = new THREE.Box3(
                new THREE.Vector3(part.minX, part.minY, part.minZ),
                new THREE.Vector3(part.maxX, part.maxY, part.maxZ)
            );
            const pos = bounds.getCenter(new THREE.Vector3());
            pos.y = part.minY;
            const tile: StrongholdBrick = { ...part, id, bounds, pos, batch, index, type: 'brick_block' };
            tiles.set(id, tile);
            for (let x = Math.floor(part.minX / CELL); x <= Math.floor(part.maxX / CELL); x++) {
                for (let z = Math.floor(part.minZ / CELL); z <= Math.floor(part.maxZ / CELL); z++) {
                    const key = cellKey(x, z);
                    const cell = cells.get(key) ?? [];
                    cell.push(tile);
                    cells.set(key, cell);
                }
            }
            tint.setScalar(.83 + ((index * 37 + Math.floor(index / 11) * 19) % 23) / 100);
            batch.setColorAt(index, tint);
            writeInstance(tile, true);
        });
        batch.computeBoundingSphere();
        for (const part of parts.keys()) {
            const tile = tiles.get(`${structure}:${name}:${part}`)!;
            if (removed.has(tile.id)) writeInstance(tile, false);
        }
        group.add(batch);
        batches.push(batch);
    }

    function nearby(x: number, z: number, range: number) {
        const result = new Set<StrongholdBrick>();
        for (let i = Math.floor((x - range) / CELL); i <= Math.floor((x + range) / CELL); i++) {
            for (let j = Math.floor((z - range) / CELL); j <= Math.floor((z + range) / CELL); j++) {
                for (const tile of cells.get(cellKey(i, j)) ?? []) {
                    if (!removed.has(tile.id)) result.add(tile);
                }
            }
        }
        return [...result];
    }

    function aim(ray: THREE.Ray, range: number) {
        let nearest: { tile: StrongholdBrick; point: THREE.Vector3; distance: number } | null = null;
        const point = new THREE.Vector3();
        for (const tile of nearby(ray.origin.x, ray.origin.z, range)) {
            if (!ray.intersectBox(tile.bounds, point)) continue;
            const distance = ray.origin.distanceTo(point);
            if (distance <= range && (!nearest || distance < nearest.distance)) {
                nearest = { tile, point: point.clone(), distance };
            }
        }
        return nearest;
    }

    function remove(id: string) {
        const tile = tiles.get(id);
        if (!tile || removed.has(id)) return null;
        removed.add(id);
        writeInstance(tile, false);
        return tile;
    }

    function restore(ids: unknown) {
        const next = new Set<string>(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
        for (const id of removed) {
            const tile = tiles.get(id);
            if (tile && !next.has(id)) writeInstance(tile, true);
        }
        for (const id of next) {
            const tile = tiles.get(id);
            if (tile && !removed.has(id)) writeInstance(tile, false);
        }
        removed.clear();
        for (const id of next) removed.add(id);
    }

    return {
        add, aim, nearby, remove, restore,
        removedIds: () => [...removed],
        dispose() {
            for (const batch of batches) batch.dispose();
            geometry.dispose();
            material?.map?.dispose();
            material?.dispose();
        }
    };
}

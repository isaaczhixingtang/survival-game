import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { updatePushableRagdoll, REMAINS_LIFETIME } from '../src/game/pushableRagdoll';

function body() {
    const mesh = new THREE.Group();
    for (let i = 0; i < 6; i++) {
        const part = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.4, 0.25), new THREE.MeshBasicMaterial());
        part.position.set((i % 2) * 0.3, 0.3 + i * 0.15, 0);
        mesh.add(part);
    }
    mesh.userData.head = mesh.children[1];
    mesh.userData.legFL = mesh.children[2];
    return mesh;
}
const flat = (_x: number, _z: number) => 0;
function step(mesh: THREE.Group, type: string, start: number, seconds: number, ground = flat, pusher?: { x: number; y: number; z: number }) {
    for (let i = 0; i < seconds * 60; i++) updatePushableRagdoll(mesh, type, start + i / 60, 1 / 60, ground, pusher ? [pusher] : [], 0.7);
}

describe('pushable remains', () => {
    it.each(['pig', 'cow', 'sheep', 'chicken', 'turtle', 'horse', 'villager', 'mimic_mushroom', 'zombie', 'creeper', 'stronghold_guard', 'house_mimic', 'bee', 'cactus_snake', 'chunk_mimic', 'crystal_leviathan'])('%s collapses, settles and responds to repeated contact', type => {
        const mesh = body();
        step(mesh, type, 0, 2);
        const before = mesh.position.clone();
        const bounds = new THREE.Box3().setFromObject(mesh);
        const center = bounds.getCenter(new THREE.Vector3());
        step(mesh, type, 2, 0.5, flat, { x: center.x - 0.35, y: 0, z: center.z });
        expect(mesh.position.x).toBeGreaterThan(before.x + 0.1);
        step(mesh, type, 2.5, 2);
        const stopped = mesh.position.clone();
        const next = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
        step(mesh, type, 4.5, 0.5, flat, { x: next.x + 0.35, y: 0, z: next.z });
        expect(mesh.position.x).toBeLessThan(stopped.x - 0.1);
        expect(new THREE.Box3().setFromObject(mesh).min.y).toBeGreaterThanOrEqual(-0.001);
        expect(mesh.scale.x).toBe(1);
    });

    it('preserves large and nonuniform model scale and accepts contact at the outer edge', () => {
        const mesh = body();
        mesh.scale.set(4, 3, 5);
        step(mesh, 'crystal_leviathan', 0, 2);
        expect(mesh.scale.toArray()).toEqual([4, 3, 5]);
        const bounds = new THREE.Box3().setFromObject(mesh);
        const center = bounds.getCenter(new THREE.Vector3());
        const x = mesh.position.x;
        step(mesh, 'crystal_leviathan', 2, 0.5, flat, { x: bounds.min.x - 0.15, y: 0, z: center.z });
        expect(mesh.position.x).toBeGreaterThan(x + 0.1);
        updatePushableRagdoll(mesh, 'crystal_leviathan', 29.5, 0, flat, []);
        expect(mesh.scale.toArray()).toEqual([2, 1.5, 2.5]);
    });

    it('pushes only the contacted skeleton bone and retains its displacement', () => {
        const mesh = body();
        step(mesh, 'skeleton', 0, 2);
        const positions = mesh.children.map(p => p.position.clone());
        const target = mesh.children[5].getWorldPosition(new THREE.Vector3());
        step(mesh, 'skeleton', 2, 0.3, flat, { x: target.x - 0.15, y: 0, z: target.z });
        const changes = mesh.children.map((p, i) => p.position.distanceTo(positions[i]));
        expect(changes[5]).toBeGreaterThan(0.1);
        expect(changes.some(c => c < 0.01)).toBe(true);
        const pushed = mesh.children[5].position.clone();
        step(mesh, 'skeleton', 2.3, 1);
        expect(mesh.children[5].position.distanceTo(positions[5])).toBeGreaterThan(0.1);
        expect(pushed.equals(positions[5])).toBe(false);
    });

    it('falls onto lower terrain, settles on slopes, and ignores a player on another floor', () => {
        const mesh = body();
        mesh.position.y = 5;
        step(mesh, 'pig', 0, 3, (x) => x * 0.1);
        expect(mesh.position.y).toBeLessThan(2);
        mesh.updateMatrixWorld(true);
        mesh.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            child.geometry.computeBoundingBox();
            const box = child.geometry.boundingBox!;
            for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
                const p = new THREE.Vector3(x, y, z).applyMatrix4(child.matrixWorld);
                expect(p.y).toBeGreaterThanOrEqual(p.x * 0.1 - 0.001);
            }
        });
        const before = mesh.position.x;
        step(mesh, 'pig', 3, 0.5, flat, { x: before - 0.2, y: 10, z: mesh.position.z });
        expect(Math.abs(mesh.position.x - before)).toBeLessThan(0.2);
    });

    it('stays visible past the old timeout and fades only in the last second', () => {
        const mesh = body();
        updatePushableRagdoll(mesh, 'cow', 29, 0, flat, []);
        expect(mesh.scale.x).toBe(1);
        updatePushableRagdoll(mesh, 'cow', 29.5, 0, flat, []);
        expect(mesh.scale.x).toBe(0.5);
        updatePushableRagdoll(mesh, 'cow', REMAINS_LIFETIME, 0, flat, []);
        expect(mesh.scale.x).toBe(0);
    });
});

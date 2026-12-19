import * as THREE from 'three';
import { animateZombieRagdoll } from './zombieRagdoll';
import { animateSkeletonBones } from './skeletonBones';
import { updateGuardRagdoll } from './guardRagdoll';

export const REMAINS_LIFETIME = 30;
export type RagdollPusher = { x: number; y: number; z: number };
type Ground = (x: number, z: number, y?: number) => number;
type Motion = { velocity: THREE.Vector3; spin: THREE.Vector3; tilt: THREE.Vector3 };
const motion = (): Motion => ({ velocity: new THREE.Vector3(), spin: new THREE.Vector3(), tilt: new THREE.Vector3() });

/** Geometry support points include nested heads, shells, hooves and equipment. */
function supportPoints(object: THREE.Object3D) {
    const points: THREE.Vector3[] = [];
    object.updateWorldMatrix(true, true);
    object.traverseVisible(child => {
        if (!(child instanceof THREE.Mesh)) return;
        const geometry = child.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (!box) return;
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
            points.push(new THREE.Vector3(x, y, z).applyMatrix4(child.matrixWorld));
        }
    });
    if (!points.length) points.push(object.getWorldPosition(new THREE.Vector3()));
    return points;
}

function integrate(object: THREE.Object3D, state: Motion, dt: number, ground: Ground, pushers: RagdollPusher[], loose: boolean) {
    const points = supportPoints(object);
    const bounds = new THREE.Box3().setFromPoints(points);
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = loose ? 0.25 : Math.min(1.15, Math.max(0.3, Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.5));
    for (const p of pushers) {
        const dx = center.x - p.x, dz = center.z - p.z;
        const large = !loose && Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) > 2.3;
        const distance = large ? Math.hypot(p.x - THREE.MathUtils.clamp(p.x, bounds.min.x, bounds.max.x),
            p.z - THREE.MathUtils.clamp(p.z, bounds.min.z, bounds.max.z)) : Math.hypot(dx, dz);
        const contactRadius = large ? 0 : radius;
        // Pusher Y is feet height. Ignore bodies on another floor or overhead.
        if (distance >= contactRadius + 0.38 || p.y > bounds.max.y + 0.6 || p.y + 1.8 < bounds.min.y) continue;
        const nx = Math.hypot(dx, dz) > 0.001 ? dx / Math.max(0.001, Math.hypot(dx, dz)) : 1;
        const nz = Math.hypot(dx, dz) > 0.001 ? dz / Math.max(0.001, Math.hypot(dx, dz)) : 0;
        const impulse = Math.min(1, (contactRadius + 0.38 - distance) * 4) * dt;
        state.velocity.x += nx * impulse * 24;
        state.velocity.z += nz * impulse * 24;
        state.velocity.y += impulse * 6;
        state.spin.x += nz * impulse * 18;
        state.spin.z -= nx * impulse * 18;
        state.spin.y += impulse * 4;
    }
    // Terrain gradient makes remains roll/slide downhill, including after a ledge drop.
    const floor = ground(center.x, center.z);
    if (bounds.min.y < floor + 0.2) {
        state.velocity.x -= THREE.MathUtils.clamp((ground(center.x + 0.2, center.z) - ground(center.x - 0.2, center.z)) / 0.4, -2, 2) * dt * 5;
        state.velocity.z -= THREE.MathUtils.clamp((ground(center.x, center.z + 0.2) - ground(center.x, center.z - 0.2)) / 0.4, -2, 2) * dt * 5;
    }
    state.velocity.y -= 18 * dt;
    const worldMove = state.velocity.clone().multiplyScalar(dt);
    if (object.parent) {
        const inverse = object.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        worldMove.applyQuaternion(inverse).divide(object.parent.getWorldScale(new THREE.Vector3()));
    }
    object.position.add(worldMove);
    state.spin.addScaledVector(state.tilt, -22 * dt);
    state.spin.multiplyScalar(Math.exp(-5 * dt));
    state.tilt.addScaledVector(state.spin, dt);
    state.tilt.x = THREE.MathUtils.clamp(state.tilt.x, -1.1, 1.1);
    state.tilt.z = THREE.MathUtils.clamp(state.tilt.z, -1.1, 1.1);
    object.rotateX(state.spin.x * dt);
    object.rotateY(state.spin.y * dt);
    object.rotateZ(state.spin.z * dt);
    let lift = -Infinity;
    for (const point of supportPoints(object)) lift = Math.max(lift, ground(point.x, point.z) - point.y);
    if (lift > 0) {
        // All game mob roots have an unrotated scene parent; loose bones use a yaw-only root.
        object.position.y += lift / (object.parent?.getWorldScale(new THREE.Vector3()).y || 1);
        state.velocity.y = Math.abs(state.velocity.y) > 1.2 ? Math.abs(state.velocity.y) * 0.16 : 0;
    }
    const drag = Math.exp(-(lift > -0.04 ? 4 : 0.6) * dt);
    state.velocity.x *= drag;
    state.velocity.z *= drag;
}

/** Reuses each mob's actual model. No living state or loot is changed here. */
export function updatePushableRagdoll(mesh: THREE.Group, type: string, time: number, delta: number, ground: Ground, pushers: RagdollPusher[], seed = 0) {
    if (type === 'stronghold_guard') {
        updateGuardRagdoll(mesh, time, delta, ground, pushers);
        return;
    }
    let state = mesh.userData.pushableRagdoll;
    if (!state) {
        state = mesh.userData.pushableRagdoll = {
            ...motion(), yaw: mesh.rotation.y, scale: mesh.scale.clone(), rotation: mesh.rotation.clone(),
            parts: mesh.children.map(part => ({ position: part.position.clone(), rotation: part.rotation.clone() })),
            bones: mesh.children.slice(0, 6).map(() => ({ ...motion(), offset: new THREE.Vector3(), rotation: new THREE.Quaternion() })),
        };
    }
    const fade = THREE.MathUtils.clamp(REMAINS_LIFETIME - time, 0, 1);
    // Keep full-size collision geometry until removal; shrinking is a visual final-second effect.
    mesh.scale.copy(state.scale);
    if (type === 'skeleton') {
        animateSkeletonBones(mesh, Math.min(time, 29), seed);
        mesh.updateWorldMatrix(true, true);
        mesh.children.slice(0, 6).forEach((part, i) => {
            const bone = state.bones[i];
            const base = part.position.clone();
            const rotation = part.quaternion.clone();
            part.position.add(bone.offset);
            part.quaternion.multiply(bone.rotation);
            for (let remaining = Math.min(delta, 0.25); remaining > 0.00001;) {
                const dt = Math.min(remaining, 1 / 60);
                integrate(part, bone, dt, ground, pushers, true);
                remaining -= dt;
            }
            bone.offset.copy(part.position).sub(base);
            bone.rotation.copy(rotation).invert().multiply(part.quaternion);
            part.scale.setScalar(fade);
        });
        return;
    }
    if (type === 'zombie') {
        animateZombieRagdoll(mesh, Math.min(time, 29));
        mesh.scale.copy(state.scale);
        const energy = Math.min(0.5, state.velocity.length() * 0.14);
        mesh.children.slice(1, 6).forEach((part, i) => {
            part.rotateX(Math.sin(time * 12 + i * 1.8) * energy);
            part.rotateZ(Math.cos(time * 9 + i * 1.3) * energy * 0.5);
        });
        mesh.rotation.set(state.tilt.x, state.yaw + state.tilt.y, state.tilt.z);
    } else {
        const progress = Math.min(1, time / 0.9);
        const fall = 1 - Math.pow(1 - progress, 3);
        mesh.rotation.set(state.rotation.x + state.tilt.x, state.yaw + state.tilt.y,
            (type === 'crystal_leviathan' ? state.rotation.z : -Math.PI / 2 * fall) + state.tilt.z);
        const energy = Math.min(0.5, state.velocity.length() * 0.12);
        const limbs = [mesh.userData.head, mesh.userData.legFL, mesh.userData.legFR, mesh.userData.legBL, mesh.userData.legBR, mesh.userData.armL, mesh.userData.armR, mesh.userData.legL, mesh.userData.legR, ...(mesh.userData.legs || [])].filter(Boolean);
        mesh.children.forEach((part, i) => {
            part.position.copy(state.parts[i].position);
            part.rotation.copy(state.parts[i].rotation);
            if (limbs.includes(part) || (type === 'villager' && i > 0)) {
                const swing = fall * (0.25 + Math.sin(time * 11 + i * 1.7) * (0.25 * (1 - progress) + energy));
                part.rotation.x += swing * (i % 2 ? 1 : -1);
                part.rotation.z += fall * (i % 2 ? 0.22 : -0.22);
            }
        });
    }
    for (let remaining = Math.min(delta, 0.25); remaining > 0.00001;) {
        const dt = Math.min(remaining, 1 / 60);
        integrate(mesh, state, dt, ground, pushers, false);
        remaining -= dt;
    }
    mesh.scale.copy(state.scale).multiplyScalar(fade);
}

/** Include nested joints so special mobs keep their exact host pose on clients. */
export function captureRemainsPose(object: THREE.Object3D): RemainsPose {
    return { position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(),
        visible: object.visible, children: object.children.map(captureRemainsPose) };
}
export type RemainsPose = { position: number[]; rotation: ReturnType<THREE.Euler['toArray']>; scale: number[]; visible: boolean; children: RemainsPose[] };
export function applyRemainsPose(object: THREE.Object3D, pose: RemainsPose) {
    object.position.fromArray(pose.position);
    object.rotation.fromArray(pose.rotation);
    object.scale.fromArray(pose.scale);
    object.visible = pose.visible;
    pose.children.forEach((child, i) => { if (object.children[i]) applyRemainsPose(object.children[i], child); });
}

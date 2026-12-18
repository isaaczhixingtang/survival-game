import * as THREE from 'three';

export const SKELETON_BONE_LIFETIME = 30;

/** Animate the six existing body parts in local space; the seed is sent by the host. */
export function animateSkeletonBones(mesh: THREE.Group, time: number, seed: number) {
    if (!mesh.userData.boneParts) {
        mesh.userData.boneParts = mesh.children.slice(0, 6).map((part, i) => ({
            position: part.position.clone(), rotation: part.rotation.clone(),
            angle: ((seed * 997 + i * 2.399963) % (Math.PI * 2)),
        }));
        // The bow is equipment, not a bone or a loot drop.
        const bow = mesh.children[2]?.children[0];
        if (bow) bow.visible = false;
    }
    const scatter = seed >= 0.5;
    const progress = Math.min(1, Math.max(0, time) / 1.15);
    const ease = 1 - Math.pow(1 - progress, 3);
    const fade = time <= SKELETON_BONE_LIFETIME - 1 ? 1 : Math.max(0, SKELETON_BONE_LIFETIME - time);
    mesh.userData.boneParts.forEach((start: any, i: number) => {
        const part = mesh.children[i];
        const distance = scatter ? 0.8 + i * 0.16 : 0.12 + (i % 3) * 0.13;
        const groundHeight = i === 1 ? 0.14 : 0.07 + (i % 2) * 0.06;
        part.position.set(
            THREE.MathUtils.lerp(start.position.x, Math.cos(start.angle) * distance, ease),
            THREE.MathUtils.lerp(start.position.y, groundHeight, ease) + Math.sin(progress * Math.PI) * (scatter ? 0.65 : 0.12),
            THREE.MathUtils.lerp(start.position.z, Math.sin(start.angle) * distance, ease),
        );
        part.rotation.set(
            THREE.MathUtils.lerp(start.rotation.x, Math.PI / 2 + (scatter ? i * 0.55 : 0), ease),
            THREE.MathUtils.lerp(start.rotation.y, start.angle, ease),
            THREE.MathUtils.lerp(start.rotation.z, scatter ? i * 1.2 : (i % 2) * 0.35, ease),
        );
        part.scale.setScalar(fade);
    });
}

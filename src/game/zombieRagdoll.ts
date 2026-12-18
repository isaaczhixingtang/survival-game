import * as THREE from 'three';

export const ZOMBIE_CORPSE_LIFETIME = 30;

/** Pose the existing parts around their shoulders, hips and neck in torso space. */
export function animateZombieRagdoll(mesh: THREE.Group, time: number) {
    const progress = Math.min(1, Math.max(0, time) / 1.1);
    const fall = 1 - Math.pow(1 - progress, 3);
    const wobble = Math.sin(progress * Math.PI * 3) * (1 - progress) * 0.18;
    const torsoAngle = -Math.PI / 2 * fall;
    const torsoRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(torsoAngle, 0, 0.12 * fall));
    const torsoCenter = new THREE.Vector3(0, THREE.MathUtils.lerp(1, 0.36, fall), 0);
    const [torso, head, leftArm, rightArm, leftLeg, rightLeg] = mesh.children;
    torso.position.copy(torsoCenter);
    torso.quaternion.copy(torsoRotation);

    const placePart = (part: THREE.Object3D, joint: THREE.Vector3, offset: THREE.Vector3, rotation: THREE.Euler) => {
        const localRotation = new THREE.Quaternion().setFromEuler(rotation);
        part.quaternion.copy(torsoRotation).multiply(localRotation);
        part.position.copy(offset).applyQuaternion(localRotation).add(joint).applyQuaternion(torsoRotation).add(torsoCenter);
    };
    placePart(head, new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0, 0.15, 0),
        new THREE.Euler(wobble, 0, 0.2 * fall));
    placePart(leftArm, new THREE.Vector3(-0.38, 0.45, 0), new THREE.Vector3(0, -0.325, 0),
        new THREE.Euler(-Math.PI / 2.2 * (1 - fall) + 0.35 * fall + wobble, 0, -0.85 * fall));
    placePart(rightArm, new THREE.Vector3(0.38, 0.45, 0), new THREE.Vector3(0, -0.325, 0),
        new THREE.Euler(-Math.PI / 2.2 * (1 - fall) - 0.25 * fall - wobble, 0, 0.7 * fall));
    placePart(leftLeg, new THREE.Vector3(-0.2, -0.6, 0), new THREE.Vector3(0, -0.375, 0),
        new THREE.Euler(0.2 * fall + wobble, 0, -0.25 * fall));
    placePart(rightLeg, new THREE.Vector3(0.2, -0.6, 0), new THREE.Vector3(0, -0.375, 0),
        new THREE.Euler(-0.25 * fall - wobble, 0, 0.3 * fall));
    mesh.scale.setScalar(time <= ZOMBIE_CORPSE_LIFETIME - 1 ? 1 : Math.max(0, ZOMBIE_CORPSE_LIFETIME - time));
}

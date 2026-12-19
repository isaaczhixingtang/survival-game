import * as THREE from 'three';
import type { RagdollPusher } from './pushableRagdoll';

type Ground = (x: number, z: number, y?: number) => number;
type Particle = { p: THREE.Vector3; previous: THREE.Vector3; mass: number; radius: number };
type Link = { a: number; b: number; length: number; minimum?: boolean };
type Segment = { object: THREE.Object3D; a: number; b: number; center: number; length: number };
type GuardState = { points: Particle[]; links: Link[]; segments: Segment[]; accumulator: number; torso: THREE.Object3D; head: THREE.Object3D; scale: THREE.Vector3 };
const up = new THREE.Vector3(0, 1, 0);
const fixedStep = 1 / 120;

/** Identical hierarchy on the host and late-joining clients, preserving world release poses. */
export function prepareGuardRagdoll(mesh: THREE.Group) {
    if (mesh.userData.guardRagdollPrepared) return;
    mesh.userData.guardRagdollPrepared = true;
    mesh.updateWorldMatrix(true, true);
    for (const name of ['shield', 'spearGroup', 'swordGroup']) {
        const equipment = mesh.userData[name] as THREE.Object3D | undefined;
        if (equipment) mesh.attach(equipment);
    }
    // Keep the six original parts at their network indices; append forearms and shins.
    for (const limb of mesh.children.slice(2, 6)) {
        const lower = limb.clone(false);
        lower.name = 'guard-lower-limb';
        lower.scale.y *= 0.5;
        limb.scale.y *= 0.5;
        const offset = new THREE.Vector3(0, 0.175, 0).applyQuaternion(limb.quaternion);
        lower.position.sub(offset);
        limb.position.add(offset);
        mesh.add(lower);
    }
}

function createState(mesh: THREE.Group, ground: Ground): GuardState {
    prepareGuardRagdoll(mesh);
    mesh.updateWorldMatrix(true, true);
    const points: Particle[] = [], links: Link[] = [], segments: Segment[] = [];
    const add = (p: THREE.Vector3, radius: number, mass = 1, kick = 1) => {
        // A small forward imbalance starts the fall; gravity and constraints carry the body.
        const velocity = new THREE.Vector3(0.12 * kick, 0, 0.65 * kick).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
        points.push({ p, previous: p.clone().addScaledVector(velocity, -fixedStep), mass, radius });
        return points.length - 1;
    };
    const link = (a: number, b: number, length = points[a].p.distanceTo(points[b].p), minimum = false) => links.push({ a, b, length, minimum });
    const torso = mesh.children[0], head = mesh.children[1];
    // Rigid torso scaffold: shoulder pair and hip pair, with all six distances preserved.
    for (const [x, y] of [[-0.18, 0.45], [0.18, 0.45], [-0.18, -0.35], [0.18, -0.35]]) {
        add(torso.localToWorld(new THREE.Vector3(x, y, 0)), 0.16, 0.35, y > 0 ? 1 : 0.35);
    }
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) link(a, b);
    const h = add(head.getWorldPosition(new THREE.Vector3()), 0.21, 0.7, 1.2);
    link(h, 0); link(h, 1);
    link(h, 2, 0.98, true); link(h, 3, 0.98, true);
    for (let i = 0; i < 4; i++) {
        const upper = mesh.children[i + 2];
        const lower = mesh.children.find((o, index) => index >= 6 && o.name === 'guard-lower-limb' && !segments.some(s => s.object === o))!;
        const joint = i; // left/right shoulders followed by left/right hips
        const elbow = add(upper.localToWorld(new THREE.Vector3(0, -0.35, 0)), 0.085, 1, i % 2 ? -0.25 : 0.25);
        const end = add(lower.localToWorld(new THREE.Vector3(0, -0.35, 0)), 0.085, 1.4, i < 2 ? 0.2 : 0);
        link(joint, elbow, 0.35); link(elbow, end, 0.35);
        link(joint, end, i < 2 ? 0.38 : 0.58, true); // Limit elbow/knee flexion.
        if (i >= 2) {
            // Hip limits keep thighs out of the chest while allowing bent, loose legs.
            link(i - 2, elbow, 0.94, true);
            link(i - 2, end, 1.12, true);
        }
        segments.push({ object: upper, a: joint, b: elbow, center: 0.5, length: 0.35 }, { object: lower, a: elbow, b: end, center: 0.5, length: 0.35 });
    }
    for (const name of ['shield', 'spearGroup', 'swordGroup']) {
        const object = mesh.userData[name] as THREE.Object3D | undefined;
        if (!object?.visible) continue;
        const length = name === 'spearGroup' ? 3.65 : name === 'shield' ? 1.3 : 1.08;
        const center = name === 'spearGroup' ? 0.225 : name === 'shield' ? 0 : 0.4;
        const a = add(object.localToWorld(new THREE.Vector3(0, center + length / 2, 0)), 0.04, 1, name === 'shield' ? -1.3 : 1.5);
        const b = add(object.localToWorld(new THREE.Vector3(0, center - length / 2, 0)), 0.04, 1, name === 'shield' ? -0.3 : 0.4);
        // The living pike extends below the hand and may already cross the slab.
        // Resolve that release overlap before integration, without adding launch energy.
        const origin = object.getWorldPosition(new THREE.Vector3());
        const floor = ground(origin.x, origin.z, origin.y);
        const lift = Math.max(0, floor + 0.04 - Math.min(points[a].p.y, points[b].p.y));
        for (const i of [a, b]) { points[i].p.y += lift; points[i].previous.y += lift; }
        link(a, b);
        segments.push({ object, a, b, center: 0.5 - center / length, length });
    }
    return { points, links, segments, accumulator: 0, torso, head, scale: mesh.scale.clone() };
}

function pose(mesh: THREE.Group, state: GuardState) {
    const p = state.points;
    const shoulders = p[0].p.clone().add(p[1].p).multiplyScalar(0.5);
    const hips = p[2].p.clone().add(p[3].p).multiplyScalar(0.5);
    // Keep the root near the body so existing contact, entity position and network code agree.
    mesh.position.copy(hips).add(new THREE.Vector3(0, -0.6, 0));
    if (mesh.parent) mesh.parent.worldToLocal(mesh.position);
    mesh.updateWorldMatrix(true, false);
    const inverseRotation = mesh.getWorldQuaternion(new THREE.Quaternion()).invert();
    const place = (object: THREE.Object3D, position: THREE.Vector3, rotation: THREE.Quaternion) => {
        object.position.copy(mesh.worldToLocal(position.clone()));
        object.quaternion.copy(inverseRotation).multiply(rotation);
    };
    const y = shoulders.clone().sub(hips).normalize();
    const x = p[1].p.clone().sub(p[0].p).normalize();
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    x.crossVectors(y, z).normalize();
    const torsoRotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    place(state.torso, hips.clone().lerp(shoulders, 0.4375), torsoRotation);
    const neckDirection = p[4].p.clone().sub(shoulders).normalize();
    place(state.head, p[4].p, new THREE.Quaternion().setFromUnitVectors(up, neckDirection));
    for (const s of state.segments) {
        const direction = p[s.a].p.clone().sub(p[s.b].p).normalize();
        const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction);
        if (s.object === mesh.userData.shield) {
            // A broad shield rolls onto its face, rather than balancing on its narrow edge.
            const normal = up.clone().addScaledVector(direction, -up.dot(direction));
            if (normal.lengthSq() > 0.0001) {
                normal.normalize();
                const across = new THREE.Vector3().crossVectors(direction, normal).normalize();
                rotation.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, direction, normal));
            }
        }
        place(s.object, p[s.b].p.clone().lerp(p[s.a].p, s.center), rotation);
    }
    mesh.updateWorldMatrix(true, true);
}

/** Project each actual oriented box onto its supporting floor, including broad shield faces. */
function contact(mesh: THREE.Group, state: GuardState, ground: Ground) {
    pose(mesh, state);
    const project = (object: THREE.Object3D, indices: number[]) => {
        let lift = 0;
        let support: THREE.Vector3 | undefined;
        const referenceY = Math.min(...indices.map(i => Math.min(state.points[i].p.y, state.points[i].previous.y)));
        object.traverseVisible(child => {
            if (!(child instanceof THREE.Mesh)) return;
            if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
            const b = child.geometry.boundingBox!;
            for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
                const v = new THREE.Vector3(x, y, z).applyMatrix4(child.matrixWorld);
                const depth = ground(v.x, v.z, referenceY) - v.y;
                if (depth > lift) { lift = depth; support = v; }
            }
        });
        if (lift > 0 && support) {
            const before = indices.map(i => state.points[i].p.y);
            if (indices.length === 2) {
                const a = state.points[indices[0]].p, b = state.points[indices[1]].p;
                const axis = b.clone().sub(a);
                const t = THREE.MathUtils.clamp(support.clone().sub(a).dot(axis) / Math.max(axis.lengthSq(), 1e-8), 0, 1);
                const weight = (1 - t) ** 2 + t ** 2;
                a.y += lift * (1 - t) / weight;
                b.y += lift * t / weight;
            } else for (const i of indices) state.points[i].p.y += lift;
            indices.forEach((i, n) => {
                const point = state.points[i];
                if (point.p.y - before[n] < 1e-8) return;
                const upwardSpeed = Math.max(0, before[n] - point.previous.y);
                point.previous.y = point.p.y - upwardSpeed;
            });
        }
    };
    project(state.torso, [0, 1, 2, 3]); project(state.head, [4]);
    for (const s of state.segments) project(s.object, [s.a, s.b]);
}

export function updateGuardRagdoll(mesh: THREE.Group, time: number, delta: number, ground: Ground, pushers: RagdollPusher[]) {
    const state: GuardState = mesh.userData.guardRagdoll || (mesh.userData.guardRagdoll = createState(mesh, ground));
    // The existing remains lifecycle and network marker also cover guard bodies.
    mesh.userData.pushableRagdoll = state;
    mesh.scale.copy(state.scale);
    state.accumulator += Math.min(Math.max(delta, 0), 0.25);
    while (state.accumulator + 1e-9 >= fixedStep) {
        state.accumulator -= fixedStep;
        const impulses = state.points.map(() => new THREE.Vector3());
        const groups = [state.points.slice(0, 13).map((_, i) => i), ...state.segments.filter(s => s.a >= 13).map(s => [s.a, s.b])];
        for (const indices of groups) {
            const bounds = new THREE.Box3().setFromPoints(indices.map(i => state.points[i].p));
            const center = bounds.getCenter(new THREE.Vector3());
            const radius = Math.min(1.15, Math.max(0.3, Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2));
            for (const player of pushers) {
                const dx = center.x - player.x, dz = center.z - player.z, distance = Math.hypot(dx, dz);
                if (distance >= radius + 0.38 || player.y > bounds.max.y + 0.6 || player.y + 1.8 < bounds.min.y) continue;
                const force = Math.min(1, (radius + 0.38 - distance) * 4) * 70 * fixedStep * fixedStep;
                for (const i of indices) impulses[i].add(new THREE.Vector3(distance > 0.001 ? dx / distance : 1, 0, distance > 0.001 ? dz / distance : 0).multiplyScalar(force));
            }
        }
        state.points.forEach((point, i) => {
            const velocity = point.p.clone().sub(point.previous).multiplyScalar(0.98);
            point.previous.copy(point.p);
            point.p.add(velocity).add(impulses[i]); point.p.y -= 18 * fixedStep * fixedStep;
        });
        for (let iteration = 0; iteration < 10; iteration++) {
            for (const link of state.links) {
                const a = state.points[link.a], b = state.points[link.b];
                const direction = b.p.clone().sub(a.p), distance = direction.length();
                if (distance < 1e-8 || (link.minimum && distance >= link.length)) continue;
                direction.multiplyScalar((distance - link.length) / (distance * (a.mass + b.mass)));
                a.p.addScaledVector(direction, a.mass); b.p.addScaledVector(direction, -b.mass);
            }
            for (const point of state.points) {
                const equipment = state.segments.find(s => s.a >= 13 && (state.points[s.a] === point || state.points[s.b] === point));
                const referenceY = equipment ? Math.min(state.points[equipment.a].previous.y, state.points[equipment.b].previous.y) : point.previous.y;
                const floor = ground(point.p.x, point.p.z, referenceY);
                if (point.p.y < floor + point.radius) {
                    point.p.y = floor + point.radius;
                    // Inelastic impact and friction remove energy instead of perpetual bouncing.
                    point.previous.x += (point.p.x - point.previous.x) * 0.25;
                    point.previous.z += (point.p.z - point.previous.z) * 0.25;
                    point.previous.y = point.p.y;
                }
            }
            if (iteration >= 8) contact(mesh, state, ground);
        }
    }
    pose(mesh, state);
    mesh.scale.copy(state.scale).multiplyScalar(THREE.MathUtils.clamp(30 - time, 0, 1));
}

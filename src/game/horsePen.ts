import * as THREE from 'three';

export const FENCE_HEIGHT = 1.48;
export const FENCE_POST = .22;
export const FENCE_RAIL_DEPTH = .13;
export const GATE_DEPTH = .16;
export const HAY_WIDTH = .86;

export const FENCE_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function isFencePiece(type: string) {
    return type === 'fence' || type === 'fence_gate';
}

const timber = new THREE.MeshStandardMaterial({ color: 0x926039, roughness: .93 });
const endGrain = new THREE.MeshStandardMaterial({ color: 0xc59257, roughness: .96 });
const edge = new THREE.MeshStandardMaterial({ color: 0xad7947, roughness: .92 });
const iron = new THREE.MeshStandardMaterial({ color: 0x3e3a34, roughness: .8 });
const straw = [0xdca83f, 0xedbd55, 0xc68f32, 0xf4cb68, 0xbc832c].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 1 }));

function box(parent: THREE.Group, material: THREE.Material | THREE.Material[],
    w: number, h: number, d: number, x: number, y: number, z = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
}

const boards = [edge, timber, endGrain, timber, timber, edge];

export function createFenceMesh() {
    const fence = new THREE.Group();
    box(fence, boards, FENCE_POST, 1.26, FENCE_POST, 0, .63);
    box(fence, boards, .255, .085, .255, 0, 1.25);
    fence.userData.arms = FENCE_DIRECTIONS.map(([dx, dz]) => {
        const arm = new THREE.Group();
        arm.rotation.y = Math.atan2(-dz, dx);
        for (const y of [.48, .98]) {
            box(arm, boards, .51, .145, FENCE_RAIL_DEPTH, .25, y);
            box(arm, edge, .49, .02, FENCE_RAIL_DEPTH + .006, .25, y + .038);
        }
        arm.visible = false;
        fence.add(arm);
        return arm;
    });
    return fence;
}

export function createFenceGateMesh() {
    const gate = new THREE.Group();
    gate.userData.leaves = [-1, 1].map(side => {
        const leaf = new THREE.Group();
        leaf.position.x = side * .48;
        gate.add(leaf);
        for (const y of [.48, .98]) {
            box(leaf, boards, .46, .145, .14, -side * .23, y);
            box(leaf, iron, .11, .06, .165, -side * .049, y);
        }
        box(leaf, boards, .075, .69, .14, -side * .42, .73);
        box(leaf, boards, .079, .77, .14, -side * .045, .73);
        box(leaf, iron, .091, .064, .176, -side * .42, 1.02);
        return leaf;
    });
    return gate;
}

export function poseFenceGate(gate: THREE.Group, open: boolean) {
    gate.userData.leaves[0].rotation.y = open ? Math.PI / 2 : 0;
    gate.userData.leaves[1].rotation.y = open ? -Math.PI / 2 : 0;
}

export function createHayBaleMesh() {
    const bale = new THREE.Group();
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .76, 12), [straw[0], straw[1], straw[2]]);
    roll.rotation.x = Math.PI / 2;
    roll.position.y = .41;
    roll.castShadow = true;
    roll.receiveShadow = true;
    bale.add(roll);

    for (const side of [-1, 1]) {
        const points: THREE.Vector3[] = [];
        for (let i = 0; i <= 75; i++) {
            const angle = i * .29;
            const radius = i * .0052;
            points.push(new THREE.Vector3(Math.cos(angle) * radius, .41 + Math.sin(angle) * radius, side * .384));
        }
        bale.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
            new THREE.LineBasicMaterial({ color: 0xa36a24 })));
    }
    for (let i = 0; i < 48; i++) {
        const angle = i * 2.399963;
        const radius = .41 + (i % 3) * .006;
        const strand = new THREE.Mesh(new THREE.BoxGeometry(.013, .011, .12 + (i % 5) * .033), straw[i % straw.length]);
        strand.position.set(Math.cos(angle) * radius, .41 + Math.sin(angle) * radius, ((i * 17) % 41 - 20) * .014);
        strand.rotation.z = angle - Math.PI / 2;
        bale.add(strand);
    }
    return bale;
}

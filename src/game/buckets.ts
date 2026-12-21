import * as THREE from 'three';

export const BUCKET_NAMES = {
    empty_bucket: 'Empty Bucket',
    water_bucket: 'Water Bucket',
    elementium_essence_bucket: 'Elementium Essence Bucket',
};

type Bucket = keyof typeof BUCKET_NAMES;
type FilledBucket = Exclude<Bucket, 'empty_bucket'>;

export function isBucket(item: unknown): item is Bucket {
    return typeof item === 'string' && Object.hasOwn(BUCKET_NAMES, item);
}

export function getBucketFill(
    scene: THREE.Scene,
    camera: THREE.Camera,
    playerModel: THREE.Object3D | null,
    sources: ReadonlyMap<THREE.Mesh, FilledBucket>,
): FilledBucket | undefined {
    const reach = 6;
    const ray = new THREE.Raycaster(
        camera.getWorldPosition(new THREE.Vector3()),
        camera.getWorldDirection(new THREE.Vector3()),
        0,
        reach,
    );
    let target: THREE.Intersection<THREE.Mesh> | undefined;
    for (const source of sources.keys()) {
        let ancestor: THREE.Object3D | null = source;
        while (ancestor && ancestor !== scene && ancestor.visible) ancestor = ancestor.parent;
        if (ancestor !== scene) continue;
        source.updateWorldMatrix(true, false);
        const [hit] = ray.intersectObject<THREE.Mesh>(source, false);
        if (hit && (!target || hit.distance < target.distance)) target = hit;
    }
    if (!target) return;

    // Test the same sightline against visible world meshes, excluding the player's model.
    ray.far = target.distance - 0.001;
    const hits: THREE.Intersection[] = [];
    function isBlocked(object: THREE.Object3D): boolean {
        if (!object.visible || object === camera || object === playerModel) return false;
        if (object instanceof THREE.Mesh && !sources.has(object) && camera.layers.test(object.layers)) {
            object.raycast(ray, hits);
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            if (hits.some(hit => {
                const material = materials[hit.face?.materialIndex ?? 0];
                return material?.visible && material.depthWrite && !material.wireframe;
            })) return true;
            hits.length = 0;
        }
        return object.children.some(isBlocked);
    }

    scene.updateMatrixWorld();
    if (!isBlocked(scene)) return sources.get(target.object);
}

export function drawBucketIcon(ctx: CanvasRenderingContext2D, type: Bucket) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const metal = ctx.createLinearGradient(8, 0, 56, 0);
    metal.addColorStop(0, '#4b5e75');
    metal.addColorStop(.35, '#c5d1df');
    metal.addColorStop(.62, '#8a9db2');
    metal.addColorStop(1, '#4c6079');
    ctx.beginPath();
    ctx.moveTo(10, 23);
    ctx.lineTo(54, 23);
    ctx.lineTo(48, 51);
    ctx.quadraticCurveTo(32, 61, 16, 51);
    ctx.closePath();
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.strokeStyle = '#182535';
    ctx.lineWidth = 3;
    ctx.stroke();

    const liquid = type === 'water_bucket' ? '#218ee8' : '#a6eadd';
    ctx.beginPath();
    ctx.ellipse(32, 22, 22, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = type === 'empty_bucket' ? '#26384a' : liquid;
    ctx.fill();
    ctx.strokeStyle = '#d8e4f0';
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 20);
    ctx.bezierCurveTo(14, 0, 46, 0, 49, 19);
    ctx.stroke();
    if (type === 'empty_bucket') return;

    ctx.strokeStyle = type === 'water_bucket' ? '#b1edff' : '#fafff4';
    ctx.beginPath();
    ctx.moveTo(23, 23);
    ctx.quadraticCurveTo(28, 19, 33, 22);
    ctx.quadraticCurveTo(38, 25, 43, 21);
    ctx.stroke();

    if (type === 'elementium_essence_bucket') {
        ctx.fillStyle = '#fafff4';
        ctx.beginPath();
        ctx.moveTo(37, 12);
        ctx.lineTo(39, 17);
        ctx.lineTo(44, 19);
        ctx.lineTo(39, 21);
        ctx.lineTo(37, 26);
        ctx.lineTo(35, 21);
        ctx.lineTo(30, 19);
        ctx.lineTo(35, 17);
        ctx.closePath();
        ctx.fill();
    }
}

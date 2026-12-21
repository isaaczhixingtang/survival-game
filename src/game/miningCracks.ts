import * as THREE from 'three';

type Point = readonly [number, number];
type Branch = { from: number; to: number; width: number; points: Point[] };
type Projection = 'surface' | 'stone' | 'trunk';

// Each fork starts after its parent reaches the junction. Coordinates are on a 100-unit face.
const branches: Branch[] = [
    { from: 0, to: .78, width: 2.15, points: [[49, 51], [53, 48], [54, 42], [61, 39], [63, 34], [71, 32], [75, 27], [84, 25], [89, 19], [98, 16]] },
    { from: 0, to: .82, width: 2, points: [[49, 51], [44, 50], [41, 55], [33, 57], [31, 63], [24, 66], [21, 74], [14, 76], [10, 84], [1, 88]] },
    { from: .08, to: .72, width: 1.8, points: [[49, 51], [50, 57], [55, 61], [53, 67], [59, 73], [61, 81], [67, 84], [68, 96]] },
    { from: .12, to: .73, width: 1.6, points: [[49, 51], [46, 44], [40, 41], [39, 36], [32, 33], [31, 27], [23, 25], [19, 16], [12, 12]] },
    { from: .25, to: .78, width: 1.4, points: [[54, 42], [59, 46], [62, 51], [68, 50], [74, 56], [82, 55], [87, 61], [98, 62]] },
    { from: .35, to: .83, width: 1.45, points: [[41, 55], [36, 51], [29, 50], [25, 45], [19, 47], [15, 41], [8, 43], [2, 39]] },
    { from: .46, to: .88, width: 1.2, points: [[61, 39], [59, 31], [62, 27], [58, 22], [59, 16], [53, 11], [54, 2]] },
    { from: .49, to: .86, width: 1.25, points: [[53, 67], [46, 69], [43, 76], [38, 77], [37, 84], [31, 90], [30, 98]] },
    { from: .54, to: .88, width: 1.15, points: [[32, 33], [25, 35], [21, 31], [15, 32], [11, 26], [4, 25]] },
    { from: .58, to: .9, width: 1.2, points: [[68, 50], [71, 45], [77, 45], [81, 39], [88, 41], [94, 36]] },
    { from: .63, to: .9, width: 1.15, points: [[24, 66], [18, 63], [12, 65], [9, 60], [2, 60]] },
    { from: .65, to: .9, width: 1.1, points: [[61, 81], [67, 78], [71, 80], [76, 75], [82, 77], [88, 71]] },
    { from: .68, to: .89, width: 1.05, points: [[75, 27], [73, 21], [77, 16], [76, 10], [83, 5]] },
    { from: .72, to: .9, width: 1, points: [[43, 76], [47, 81], [45, 86], [50, 91], [48, 97]] },
];

function createStageTexture(stage: number) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2.56, 2.56);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const paths = branches.filter(branch => stage > branch.from).map(branch => {
        const fraction = Math.min(1, (stage - branch.from) / (branch.to - branch.from));
        const end = fraction * (branch.points.length - 1);
        const path = new Path2D();
        path.moveTo(...branch.points[0]);
        for (let i = 1; i < branch.points.length; i++) {
            const [x, y] = branch.points[i - 1];
            const [nextX, nextY] = branch.points[i];
            const length = Math.min(1, end - i + 1);
            if (length <= 0) break;
            path.lineTo(x + (nextX - x) * length, y + (nextY - y) * length);
        }
        return { path, width: branch.width };
    });

    // A narrow rim keeps the fractures legible on dark stone and bark.
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    for (const { path, width } of paths) {
        ctx.lineWidth = width + .65;
        ctx.stroke(path);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.94)';
    for (const { path, width } of paths) {
        ctx.lineWidth = width;
        ctx.stroke(path);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    return texture;
}

function createCrackMaterial(texture: THREE.Texture, projection: Projection, side: THREE.Side) {
    return new THREE.ShaderMaterial({
        uniforms: {
            ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
            crackMap: { value: texture },
            boundsMin: { value: new THREE.Vector3() },
            boundsSize: { value: new THREE.Vector3() },
            impactAngle: { value: 0 },
        },
        defines: { [projection.toUpperCase()]: 1 },
        side,
        fog: true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        vertexShader: `
            uniform vec3 boundsMin;
            uniform vec3 boundsSize;
            varying vec3 surfacePoint;
            varying vec3 surfaceNormal;
            #include <fog_pars_vertex>
            void main() {
                surfacePoint = (position - boundsMin) / boundsSize;
                surfaceNormal = normal;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_Position = projectionMatrix * mvPosition;
                #include <fog_vertex>
            }
        `,
        fragmentShader: `
            uniform sampler2D crackMap;
            uniform float impactAngle;
            varying vec3 surfacePoint;
            varying vec3 surfaceNormal;
            #include <fog_pars_fragment>
            vec2 sampleCrack(vec2 uv) {
                if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(0.0);
                vec4 ink = texture2D(crackMap, uv);
                return vec2(ink.r * ink.a, ink.a);
            }
            void main() {
                vec3 p = surfacePoint;
                #ifdef TRUNK
                    // Wrap one fracture around the lower trunk, centered on the first hit.
                    float turn = (atan(p.x - 0.5, p.z - 0.5) - impactAngle) / 6.283185;
                    vec2 ink = sampleCrack(vec2(0.5 + (fract(turn + 0.5) - 0.5) * 2.2, (p.y - 0.17) / 0.34));
                #elif defined(STONE)
                    // Embedded rocks are flattened. A top projection crosses their facets continuously.
                    vec2 ink = sampleCrack(p.xz);
                #else
                    vec3 facing = pow(abs(normalize(surfaceNormal)), vec3(8.0));
                    vec2 ink = (sampleCrack(p.zy) * facing.x + sampleCrack(p.xz) * facing.y
                              + sampleCrack(p.xy) * facing.z) / dot(facing, vec3(1.0));
                #endif
                if (ink.y < 0.01) discard;
                gl_FragColor = vec4(mix(vec3(0.003, 0.0018, 0.001), vec3(0.43, 0.33, 0.25), ink.x / ink.y), ink.y);
                #include <colorspace_fragment>
                #include <fog_fragment>
            }
        `,
    });
}

export function createMiningCracks() {
    const textures = new Map<number, THREE.Texture>();
    const active = new Map<THREE.Object3D, { stage: number; meshes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] }>();

    function clear(root: THREE.Object3D) {
        const overlay = active.get(root);
        if (!overlay) return;
        for (const mesh of overlay.meshes) {
            mesh.removeFromParent();
            mesh.material.dispose();
        }
        active.delete(root);
    }

    function update(root: THREE.Object3D, hits: number, hitsToBreak: number, projection: Projection = 'surface', viewPosition?: THREE.Vector3) {
        const stage = Math.floor(10 * hits / hitsToBreak);
        if (stage === 0 || hits >= hitsToBreak) {
            clear(root);
            return;
        }

        const existing = active.get(root);
        if (existing?.stage === stage) return;
        let texture = textures.get(stage);
        if (!texture) {
            texture = createStageTexture(stage / 10);
            textures.set(stage, texture);
        }
        if (existing) {
            existing.stage = stage;
            for (const mesh of existing.meshes) mesh.material.uniforms.crackMap.value = texture;
            return;
        }

        const surfaces: THREE.Mesh[] = [];
        root.traverse(object => {
            if (!(object instanceof THREE.Mesh) || !object.geometry.hasAttribute('normal')) return;
            for (let parent = object.parent; parent && parent !== root; parent = parent.parent) {
                if (parent.name === 'campfireFlames' || parent.name === 'torchFlame') return;
            }
            surfaces.push(object);
        });
        const meshes = surfaces.map(surface => {
            const geometry = surface.geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            const bounds = geometry.boundingBox!;
            const material = createCrackMaterial(texture, projection, Array.isArray(surface.material) ? THREE.FrontSide : surface.material.side);
            material.uniforms.boundsMin.value.copy(bounds.min);
            const size = bounds.getSize(new THREE.Vector3()).max(new THREE.Vector3(.0001, .0001, .0001));
            material.uniforms.boundsSize.value.copy(size);
            if (projection === 'trunk' && viewPosition) {
                const local = surface.worldToLocal(viewPosition.clone()).sub(bounds.min).divide(size);
                material.uniforms.impactAngle.value = Math.atan2(local.x - .5, local.z - .5);
            }
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = 'cracksOverlay';
            mesh.layers.mask = surface.layers.mask;
            // Shared geometry stays in the parent's local space and out of targeting.
            mesh.raycast = () => {};
            surface.add(mesh);
            return mesh;
        });
        active.set(root, { stage, meshes });
    }

    function clearAll() {
        for (const root of active.keys()) clear(root);
    }

    return {
        update,
        clear,
        clearAll,
        dispose() {
            clearAll();
            for (const texture of textures.values()) texture.dispose();
            textures.clear();
        },
    };
}

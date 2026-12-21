import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAPITAL, CAPITAL_ELEMENTIUM_ESSENCE, CAPITAL_QUANTOM_GRASS } from './capitalStronghold';
import { advanceQuantomPlant, createQuantomPlantState, QUANTOM_STAGES, type QuantomStage } from './quantomPlant';

function createEssence() {
    const group = new THREE.Group();
    group.name = 'elementiumEssence';
    const material = new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, origin: { value: new THREE.Vector2(CAPITAL.x, CAPITAL.z) } },
        vertexShader: `
            varying vec2 surface;
            void main() {
                surface = (modelMatrix * vec4(position, 1.0)).xz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float time;
            uniform vec2 origin;
            varying vec2 surface;
            void main() {
                vec2 p = surface - origin;
                float swell = sin(p.x * .67 + p.y * .39 - time * .66 + sin(p.y * .73 + time * .46));
                float ripple = sin(p.x * 2.1 - p.y * 1.6 + time * .83 + swell * 1.4 + .8 * sin(p.y * 1.1));
                float pearlescence = .5 + .5 * sin(p.y * .43 + p.x * .54 + swell + time * .35);
                float veins = smoothstep(.86, 1.0, ripple) * (.2 + .8 * pearlescence);
                vec3 liquid = mix(vec3(.54, .72, .72), vec3(.90, .96, .98), .5 + .5 * swell);
                liquid = mix(liquid, vec3(1.0), veins);
                gl_FragColor = vec4(liquid, 1.0);
                #include <colorspace_fragment>
            }
        `,
        toneMapped: false
    });
    const rows = CAPITAL_ELEMENTIUM_ESSENCE.map(box =>
        new THREE.PlaneGeometry(box.maxX - box.minX, box.maxZ - box.minZ).rotateX(-Math.PI / 2)
            .translate((box.minX + box.maxX) / 2 - CAPITAL.x, box.maxY, (box.minZ + box.maxZ) / 2 - CAPITAL.z));
    const surface = new THREE.Mesh(mergeGeometries(rows), material);
    surface.position.set(CAPITAL.x, 0, CAPITAL.z);
    group.add(surface);
    for (const row of rows) row.dispose();
    return { group, surface, time: material.uniforms.time };
}

function createTurf() {
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        const fleck = (Math.imul(x + 1, 73) ^ Math.imul(z + 1, 151) ^ Math.imul(x * z + 1, 47)) & 63;
        const edge = x === 0 || z === 0 || x === size - 1 || z === size - 1;
        const shade = edge ? .72 : 1;
        data.set([(38 + fleck * .65) * shade, (119 + fleck * 1.45) * shade, (57 + fleck * .59) * shade, 255], (z * size + x) * 4);
    }
    const map = new THREE.DataTexture(data, size, size);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;

    const edge = new THREE.MeshStandardMaterial({ color: 0x245139, roughness: 1 });
    const top = new THREE.MeshStandardMaterial({ map, roughness: .88, emissive: 0x265b36, emissiveIntensity: .38 });
    const height = CAPITAL_QUANTOM_GRASS[0].maxY - CAPITAL_QUANTOM_GRASS[0].minY;
    const turf = new THREE.InstancedMesh(new THREE.BoxGeometry(1, height, 1),
        [edge, edge, top, edge, edge, edge], CAPITAL_QUANTOM_GRASS.length);
    turf.name = 'quantomGrass';
    turf.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    for (const [i, box] of CAPITAL_QUANTOM_GRASS.entries()) {
        matrix.makeTranslation(box.minX + .5, box.minY + height / 2, box.minZ + .5);
        turf.setMatrixAt(i, matrix);
        const tint = .80 + ((i * 29) % 17) / 85;
        turf.setColorAt(i, new THREE.Color(tint, tint, tint));
    }
    return turf;
}

// The ends taper around each sampled centerline, giving each frond a pointed tip.
function plantCurve(points: number[][], radius: number, taper: boolean) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)));
    const segments = 12;
    const sides = 6;
    const geometry = new THREE.TubeGeometry(curve, segments, radius, sides);
    if (taper) {
        const positions = geometry.attributes.position;
        for (let i = 0; i <= segments; i++) {
            const center = curve.getPointAt(i / segments);
            const scale = Math.max(.035, Math.sin(Math.PI * (.18 + .82 * i / segments)) ** .72);
            for (let j = 0; j <= sides; j++) {
                const k = i * (sides + 1) + j;
                positions.setXYZ(k, center.x + (positions.getX(k) - center.x) * scale,
                    center.y + (positions.getY(k) - center.y) * scale,
                    center.z + (positions.getZ(k) - center.z) * scale);
            }
        }
        geometry.computeVertexNormals();
    }
    return geometry;
}

function createPlantShape(stage: QuantomStage) {
    const fronds: THREE.BufferGeometry[] = [];
    const curve = (points: number[][], radius: number, taper = true) => fronds.push(plantCurve(points, radius, taper));
    const [headX, headY, cupScale] = {
        sprout: [0, .10, .68], sapling: [.11, .48, .88],
        adult: [.30, 1.04, 1.13], dead: [-.02, .89, 0]
    }[stage];
    if (stage === 'adult') curve([[0, 0], [.04, .25], [.24, .53], [.33, .84], [headX, headY]], .047, false);
    if (stage === 'sapling') curve([[0, 0], [.04, .22], [headX, headY]], .044, false);
    if (stage === 'dead') {
        curve([[0, 0], [.22, .17], [.36, .47], [.26, .77], [headX, headY]], .053, false);
        for (let i = 0; i < 5; i++) {
            const z = (i - 2) * .16;
            curve([[headX, headY], [-.22, .80 + i * .018, z * .65],
                [-.38, .59, z], [-.55 + i * .05, .30 + Math.abs(i - 2) * .055, z * 1.25]], .068);
        }
    } else {
        for (let i = 0; i < 5; i++) {
            const angle = i * Math.PI * 2 / 5;
            const tipHeight = i % 2 ? .47 : .53;
            const point = (r: number, y: number) => [headX + Math.cos(angle) * r * cupScale,
                headY + y * cupScale, Math.sin(angle) * r * cupScale];
            curve([point(.025, -.04), point(.22, .065), point(.32, .27), point(.24, tipHeight)], .061 * cupScale);
        }
    }
    const geometry = mergeGeometries(fronds);
    for (const frond of fronds) frond.dispose();
    return { geometry, core: stage === 'dead' ? null : new THREE.Vector3(headX, headY + .28 * cupScale, 0), cupScale };
}

export function createCapitalGarden() {
    const group = new THREE.Group();
    group.name = 'capitalGarden';
    const essence = createEssence();
    group.add(essence.group, createTurf());

    const stems = new THREE.MeshStandardMaterial({ color: 0x51cf79, emissive: 0x126936, emissiveIntensity: .45, roughness: .76 });
    const deadStems = new THREE.MeshStandardMaterial({ color: 0x8b7655, emissive: 0x44312b, emissiveIntensity: .5, roughness: .95 });
    const flash = new THREE.MeshBasicMaterial({ color: 0xd3fff0 });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xdcffe9 });
    const seed = new THREE.IcosahedronGeometry(.13, 0);
    const shapes = Object.fromEntries(QUANTOM_STAGES.map(stage => [stage, createPlantShape(stage)])) as
        Record<QuantomStage, ReturnType<typeof createPlantShape>>;
    const plantPlots = CAPITAL_QUANTOM_GRASS.filter(box => {
        const x = box.minX + .5 - CAPITAL.x, z = box.minZ + .5 - CAPITAL.z;
        return (x + z * 3) % 4 === 0;
    });
    const startingStages: QuantomStage[] = [];
    const plants = plantPlots.map((box, i) => {
        const plant = new THREE.Group();
        plant.name = 'quantomPlant';
        plant.position.set(box.minX + .5, box.maxY, box.minZ + .5);
        plant.rotation.y = i * 2.399963;
        if (startingStages.length === 0) startingStages.push(...QUANTOM_STAGES);
        const [stage] = startingStages.splice(Math.floor(Math.random() * startingStages.length), 1);
        const state = createQuantomPlantState(stage);
        const fronds = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(shapes[state.stage].geometry, stems);
        const core = new THREE.Mesh(seed, coreMat);
        fronds.castShadow = core.castShadow = true;
        plant.add(fronds, core);
        group.add(plant);
        return { plant, fronds, core, state };
    });
    function update(delta: number) {
        essence.time.value += delta;
        for (const { plant, fronds, core, state } of plants) {
            const { stage, visible, flashing } = advanceQuantomPlant(state, delta);
            const shape = shapes[stage];
            plant.visible = visible;
            fronds.geometry = shape.geometry;
            fronds.material = flashing ? flash : stage === 'dead' ? deadStems : stems;
            core.visible = shape.core !== null;
            if (shape.core) {
                core.position.copy(shape.core);
                core.scale.set(shape.cupScale * .86, shape.cupScale * 1.2, shape.cupScale * .86);
            }
            plant.userData.stage = stage;
        }
    }
    update(0);
    return { group, essenceSurface: essence.surface, update };
}

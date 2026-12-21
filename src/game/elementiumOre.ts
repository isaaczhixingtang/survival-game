import * as THREE from 'three';

const CRYSTALS = [
    { x: 19, y: 36, size: .72, tilt: -.47 },
    { x: 33, y: 31, size: 1, tilt: .13 },
    { x: 46, y: 39, size: .62, tilt: .55 }
];

export function drawElementiumOre(ctx: CanvasRenderingContext2D) {
    ctx.shadowBlur = 11;
    ctx.shadowColor = '#e8f6ff';
    for (const { x, y, size, tilt } of CRYSTALS) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.scale(size, size);
        ctx.fillStyle = '#faffff';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(9, -7);
        ctx.lineTo(7, 14);
        ctx.lineTo(0, 20);
        ctx.lineTo(-8, 12);
        ctx.lineTo(-9, -7);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#b9c9dc';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(9, -7);
        ctx.lineTo(7, 14);
        ctx.lineTo(0, 20);
        ctx.lineTo(3, -5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
    ctx.shadowBlur = 0;
}

export function createElementiumOreMesh() {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
        vertexColors: true, emissive: 0xeaf5ff, emissiveIntensity: .45, roughness: .35, flatShading: true
    });
    const geometry = new THREE.OctahedronGeometry(.15);
    geometry.scale(.54, 1.48, .54);
    const colors = [0xffffff, 0xc9dbef, 0xeef6ff, 0xaebfd4];
    const vertices = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) {
        const color = new THREE.Color(colors[Math.floor(i / 3) % colors.length]);
        vertices.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(vertices, 3));
    for (const { x, y, size, tilt } of CRYSTALS) {
        const crystal = new THREE.Mesh(geometry, material);
        crystal.position.set((x - 32) * .009, (39 - y) * .009, (x - 32) * .002);
        crystal.scale.setScalar(size);
        crystal.rotation.z = -tilt;
        group.add(crystal);
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const halo = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    halo.addColorStop(0, 'rgba(219,239,255,.48)');
    halo.addColorStop(.45, 'rgba(219,239,255,.16)');
    halo.addColorStop(1, 'rgba(219,239,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 64, 64);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    glow.position.y = .05;
    glow.scale.set(.8, .9, 1);
    group.add(glow);
    return group;
}

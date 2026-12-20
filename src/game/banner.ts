import * as THREE from 'three';

export const BANNER_SIZE = { width: .9, depth: .2, height: 1.8 };

function drawCapitalBannerPattern(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
    ctx.fillStyle = '#eaf0ed';
    ctx.fillRect(x, y, width, height);
    const stripes = [
        { color: '#ab2922', points: [[0, 0], [.18, 0], [1, .82], [1, 1], [.82, 1], [0, .18]] },
        { color: '#ffd83b', points: [[.82, 0], [1, 0], [1, .18], [.18, 1], [0, 1], [0, .82]] }
    ];
    for (const stripe of stripes) {
        ctx.fillStyle = stripe.color;
        ctx.beginPath();
        stripe.points.forEach(([u, v], i) => {
            if (i === 0) ctx.moveTo(x + u * width, y + v * height);
            else ctx.lineTo(x + u * width, y + v * height);
        });
        ctx.closePath();
        ctx.fill();
    }
    ctx.fillStyle = '#202025';
    ctx.beginPath();
    ctx.ellipse(x + width / 2, y + height / 2, width * .27, height * .135, 0, 0, Math.PI * 2);
    ctx.fill();
}

function createCapitalBannerTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) drawCapitalBannerPattern(ctx, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

export function createBannerMesh(onStand: boolean, { capitalPattern = false } = {}) {
    const banner = new THREE.Group();
    const cloth = new THREE.PlaneGeometry(.76, 1.48, 32, 24);
    const vertices = cloth.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i);
        const across = x / .38;
        const down = .5 - vertices.getY(i) / 1.48;
        const fold = Math.sin(across * Math.PI * 1.6 + down * 1.4);
        vertices.setXYZ(i, x * (1 - .12 * down ** 5), 1.73 - 1.48 * down + .12 * across ** 4 * down ** 6,
            .035 + (.018 + down * .045) * fold);
    }
    cloth.computeVertexNormals();
    const fabric = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: capitalPattern ? createCapitalBannerTexture() : null,
        side: THREE.DoubleSide,
        roughness: 1
    }));
    fabric.name = 'bannerCloth';
    banner.add(fabric);

    const wood = new THREE.MeshStandardMaterial({ color: 0x65412a, roughness: .85 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .86, 12), wood);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 1.75, .03);
    banner.add(rod);
    const brass = new THREE.MeshStandardMaterial({ color: 0xb88a45, metalness: .45, roughness: .55 });
    for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(.032, 10, 8), brass);
        cap.position.set(side * .418, 1.75, .03);
        banner.add(cap);
        if (!onStand) {
            const bracket = new THREE.Mesh(new THREE.BoxGeometry(.042, .06, .1), brass);
            bracket.position.set(side * .32, 1.75, -.025);
            banner.add(bracket);
        }
    }
    if (onStand) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, 1.75, 12), wood);
        pole.position.set(0, .875, -.055);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .06, 12), wood);
        foot.position.set(0, .03, -.035);
        banner.add(pole, foot);
    }
    banner.traverse(child => { if (child instanceof THREE.Mesh) child.castShadow = true; });
    return banner;
}

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = __dirname;
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.RAGDOLL_BROWSER_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: path.join(out, '.recording'), size: { width: 1280, height: 800 } } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto(process.env.RAGDOLL_BASE_URL || 'http://localhost:3106');
  await page.waitForFunction(() => window.__gameTestAPI, null, { polling: 100, timeout: 30000 });
  await page.evaluate(() => {
    const a = window.__gameTestAPI; a.startNewWorld(); a.gameActive = true; a.isHost = true;
    a.zombies.splice(0); a.animals.splice(0); a.villagers.splice(0); a.bees.splice(0);
    a.scene.children.forEach(o => { o.visible = o.isLight || o.isCamera || o.name === 'staticTerrain'; if (o.isAmbientLight) o.intensity = 1.3; });
    a.camera.children.forEach(o => o.visible = false);
    document.querySelectorAll('body *').forEach(e => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; });
    const label = document.createElement('div'); label.id = 'capture-label'; label.style = 'position:fixed;top:20px;left:20px;background:#102336ed;color:#fff;padding:14px 20px;border-radius:10px;font:600 20px system-ui;z-index:99999;visibility:visible;white-space:pre-line'; document.body.appendChild(label);
    window.label = text => label.textContent = text;
    window.bounds = mesh => {
      mesh.updateWorldMatrix(true, true);
      const min = mesh.position.clone().set(Infinity, Infinity, Infinity), max = mesh.position.clone().set(-Infinity, -Infinity, -Infinity);
      mesh.traverseVisible(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox;
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const p = mesh.position.clone().set(x, y, z).applyMatrix4(o.matrixWorld); min.min(p); max.max(p); }
      });
      return { min, max, center: min.clone().add(max).multiplyScalar(0.5), size: max.clone().sub(min) };
    };
    const floor = a.getTerrainHeight(60, 20);
    window.makeDemo = type => {
      a.isHost = true; a.isConnected = false; a.camera.position.set(100, 20, 100);
      let mob, mesh;
      if (['creeper', 'stronghold_guard', 'house_mimic'].includes(type)) {
        mesh = a[{ creeper: 'createCreeperMesh', stronghold_guard: 'createStrongholdGuardMesh', house_mimic: 'createHouseMimicMesh' }[type]](); mesh.position.set(60, floor, 20);
        mob = { id: type, type, mesh, health: 1, isDead: false, ry: 0 }; a.zombies.push(mob); a.scene.add(mesh);
      } else if (type === 'bee') {
        mesh = a.createBeeMesh(); mesh.position.set(60, floor + 2, 20); a.scene.add(mesh);
        mob = { id: type, type, mesh, pos: mesh.position.clone(), hp: 1 }; a.bees.push(mob);
      } else if (type === 'cactus_snake') {
        // Reuse the actual procedural snake and pose it extended before the lethal hit.
        mob = a.cactusSnakes[0]; mob.base.set(60, floor + 2, 20); mob.extension = 2;
        a.camera.position.set(60, floor + 3, 22); a.updateCactusSnakes(0.01);
        mesh = mob.head;
      } else if (type === 'chunk_mimic') {
        mob = a.createChunkMimic({ id: type, x: 60, y: floor + 1.6, z: 20, width: 3, depth: 4, color: 0x568344, food: 'stone', phase: 'standing', extension: 1, health: 1 }); mesh = mob.mesh;
      } else {
        mob = a.crystalLeviathans[0]; mob.pos.set(60, floor + 12, 20); mob.mesh.position.copy(mob.pos); mob.hp = 1; mesh = mob.mesh;
      }
      window.current = { type, mob, mesh };
      window.focus = () => {
        const d = window.current;
        const markerVisible = window.marker?.visible;
        a.scene.children.forEach(o => { o.visible = o.isLight || o.isCamera || o.name === 'staticTerrain' || o === d.mesh || (o === window.marker && markerVisible) || (d.type === 'cactus_snake' && o === d.mob.neck && !d.mob.dead); });
        d.mesh.visible = true;
        const b = window.bounds(d.mesh); const span = Math.max(0.8, b.size.x, b.size.y, b.size.z);
        a.camera.position.copy(b.center).add(b.center.clone().set(span * 0.95, span * 0.85, span * 1.25)); a.camera.lookAt(b.center);
        a.renderer.render(a.scene, a.camera);
      };
      window.tick = (dt, p) => {
        a.camera.position.set(p?.x ?? 100, p?.y ?? 20, p?.z ?? 100);
        if (type === 'bee') a.updateBees(dt);
        else if (type === 'cactus_snake') { a.updateCactusSnakes(dt); window.current.mesh = mob.mesh || mob.head; }
        else if (type === 'chunk_mimic') a.updateAnimals(dt);
        else if (type === 'crystal_leviathan') a.updateCrystalLeviathans(dt);
        else a.updateZombies(dt);
      };
      window.kill = () => {
        if (type === 'bee') a.handleNetworkMessage(JSON.stringify({ type: 'damage-bee', id: mob.id, damage: 100 }));
        else if (type === 'cactus_snake') a.hurtCactusSnake(mob, 100);
        else if (type === 'chunk_mimic') a.handleNetworkMessage(JSON.stringify({ type: 'damage-animal', id: mob.id, damage: 100 }));
        else if (type === 'crystal_leviathan') a.hurtCrystalLeviathan(mob, 100);
        else a.handleNetworkMessage(JSON.stringify({ type: 'damage-zombie', id: mob.id, damage: 100, kx: 0, kz: 0 }));
      };
      window.focus();
    };
    window.results = [];
    window.marker = a.createVillagerMesh(); window.marker.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setHex(0x13b8ed); } }); a.scene.add(window.marker); window.marker.visible = false;
  });
  const types = ['creeper', 'stronghold_guard', 'house_mimic', 'bee', 'cactus_snake', 'chunk_mimic', 'crystal_leviathan'];
  for (const type of types) {
    await page.evaluate(type => { window.makeDemo(type); window.label(type.replaceAll('_', ' ') + ' · lethal hit → death ragdoll'); window.marker.visible = false; window.focus(); window.kill(); }, type);
    // Render the genuine death transition. Leviathans additionally retain the whole plunge/crash.
    await page.evaluate(async () => {
      const frames = window.current.type === 'crystal_leviathan' ? 100 : 24;
      for (let i = 0; i < frames; i++) { window.tick(1 / 30); window.focus(); await new Promise(r => setTimeout(r, 1000 / 30)); }
      for (let i = 0; i < 60; i++) window.tick(1 / 60);
      window.label(window.current.type.replaceAll('_', ' ') + ' · settled pushable remains\n30-second lifetime · actual game model and terrain'); window.marker.visible = false; window.focus();
    });
    await page.screenshot({ path: path.join(out, type + '-settled.png') });
    await page.evaluate(async () => {
      const a = window.__gameTestAPI, d = window.current; const contacts = [];
      for (const side of [-1, 1]) {
        const start = d.mesh.position.clone();
        for (let i = 0; i < 35; i++) {
          const b = window.bounds(d.mesh);
          const large = Math.max(b.size.x, b.size.z) > 2.3;
          const radius = Math.min(1.15, Math.max(0.3, Math.min(b.size.x, b.size.z) * 0.5));
          const x = large ? (side < 0 ? b.min.x - 0.1 : b.max.x + 0.1) : b.center.x + side * (radius + 0.1);
          const z = b.center.z, y = a.getTerrainHeight(x, z);
          window.marker.position.set(x, y, z); window.marker.scale.setScalar(d.type === 'bee' ? 0.18 : 1); window.marker.visible = true;
          window.tick(1 / 30, { x, y: y + 1.6, z });
          window.label(d.type.replaceAll('_', ' ') + ' · ' + (side < 0 ? 'first' : 'repeat') + ' contact\nBlue figure marks player feet · scripted player contact'); window.focus();
          await new Promise(r => setTimeout(r, 1000 / 30));
        }
        contacts.push({ side, before: start.toArray(), after: d.mesh.position.toArray(), displacement: d.mesh.position.x - start.x });
      }
      window.results.push({ type: d.type, contacts, scale: d.mesh.scale.toArray(), time: d.mob.deathTime });
      d.mob.deathTime = 29.9; window.tick(0.11);
      window.results.at(-1).removed = d.mesh.parent === null;
      window.marker.visible = false; d.mesh.visible = false;
    });
    console.log('Captured ' + type);
  }
  const telemetry = await page.evaluate(() => window.results);
  fs.writeFileSync(path.join(out, 'gameplay-telemetry.json'), JSON.stringify({ errors, telemetry }, null, 2));
  const video = page.video(); await context.close(); await video.saveAs(path.join(out, 'death-and-pushing.webm'));
  await browser.close(); fs.rmSync(path.join(out, '.recording'), { recursive: true, force: true });
  console.log(JSON.stringify({ errors, telemetry }, null, 2));
})().catch(e => { console.error(e); process.exit(1); });

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const mode = process.env.CAPTURE_MODE || 'after';
const out = __dirname;
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: path.join(out, '.recording'), size: { width: 1280, height: 800 } } });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto('http://localhost:3110');
  await page.waitForFunction(() => window.__gameTestAPI, null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => {
    const a = window.__gameTestAPI; a.startNewWorld(); a.gameActive = true; a.isHost = true;
    a.zombies.splice(0); a.animals.splice(0); a.villagers.splice(0); a.bees.splice(0);
    a.scene.children.forEach(o => { o.visible = o.isLight || o.isCamera || o.name === 'staticTerrain' || o.name === 'stronghold'; if (o.isAmbientLight) o.intensity = 1.3; });
    a.camera.children.forEach(o => o.visible = false);
    document.querySelectorAll('body *').forEach(e => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; });
    const label = document.createElement('div'); label.id = 'capture-label'; label.style = 'position:fixed;top:20px;left:20px;background:#102336ed;color:white;padding:14px 20px;border-radius:10px;font:600 20px system-ui;z-index:99999;visibility:visible;white-space:pre-line'; document.body.appendChild(label);
    window.demo = (upper) => {
      a.zombies.forEach(z => a.scene.remove(z.mesh)); a.zombies.splice(0);
      const base = a.getTerrainHeight(520, 930), floor = base + (upper ? 8 : 0);
      const mesh = a.createStrongholdGuardMesh(); mesh.position.set(520, floor, 930);
      // Normal equipment selection: spear visible, sword stowed by the guard animator.
      mesh.userData.swordGroup.visible = false;
      const mob = { id: 'evidence-guard', type: 'stronghold_guard', mesh, health: 1, isDead: false, ry: 0, levelY: floor };
      a.zombies.push(mob); a.scene.add(mesh); window.current = { mesh, mob, floor };
      const building = a.scene.getObjectByName('stronghold');
      building?.children.forEach(o => { o.geometry?.computeBoundingBox(); const b = o.geometry?.boundingBox; o.visible = !!b && o.position.y + b.max.y <= floor + 0.1; });
      window.render = (text) => { label.textContent = text; a.camera.position.set(523.8, floor + 4.5, 934.8); a.camera.lookAt(520, floor + 0.55, 930); a.renderer.render(a.scene, a.camera); };
      window.tick = dt => { a.camera.position.set(550, floor + 1.6, 950); a.updateZombies(dt); };
      window.kill = () => a.handleNetworkMessage(JSON.stringify({ type: 'damage-zombie', id: mob.id, damage: 100, kx: 0, kz: 0 }));
    };
  });
  const telemetry = [];
  for (const upper of [false, true]) {
    const level = upper ? 'upper-floor' : 'ground-floor';
    await page.evaluate(({upper, mode}) => { window.demo(upper); window.render(`${mode} · ${upper ? 'stronghold level 3' : 'stronghold ground floor'} · alive`); }, {upper, mode});
    await page.screenshot({ path: path.join(out, `${mode}-${level}-alive.png`) });
    await page.evaluate(() => window.kill());
    for (let frame = 0; frame < 120; frame++) {
      await page.evaluate(({mode, level, frame}) => { window.tick(1 / 30); window.render(`${mode} · ${level} · ${(frame / 30).toFixed(1)} s after lethal hit`); }, {mode, level, frame});
      if (frame === 12 || frame === 119) await page.screenshot({path: path.join(out, `${mode}-${level}-${frame === 12 ? 'collapse' : 'settled'}.png`)});
      await page.waitForTimeout(1000 / 30);
    }
    if (mode === 'after') {
      await page.evaluate(() => {
        const a = window.__gameTestAPI, {mesh, floor} = window.current;
        const points = mesh.userData.guardRagdoll.points.slice(0, 13).map(p => p.p);
        const center = points.reduce((v, p) => v.add(p), mesh.position.clone().set(0,0,0)).multiplyScalar(1 / points.length);
        a.camera.position.copy(center).add(mesh.position.clone().set(1.8, 2.1, 1.4)); a.camera.lookAt(center);
        a.renderer.render(a.scene, a.camera);
      });
      await page.screenshot({path: path.join(out, `${mode}-${level}-body-detail.png`)});
    }
    telemetry.push(await page.evaluate(() => { const {mob, mesh, floor} = window.current; return { floor, time: mob.deathTime, position: mesh.position.toArray(), parts: mesh.children.length, equipment: ['shield','spearGroup','swordGroup'].map(name => ({ name, detached: mesh.userData[name].parent === mesh, visible: mesh.userData[name].visible, position: mesh.userData[name].getWorldPosition(mesh.position.clone()).toArray() })) }; }));
    await page.evaluate(() => { for(let i = 0; i < 26 * 60 + 1; i++) window.tick(1 / 60); window.render('30-second cleanup · body and equipment removed'); });
    telemetry.at(-1).removed = await page.evaluate(() => !window.current.mesh.parent);
    await page.screenshot({path: path.join(out, `${mode}-${level}-cleanup.png`)});
  }
  fs.writeFileSync(path.join(out, `${mode}-telemetry.json`), JSON.stringify({errors, telemetry}, null, 2));
  const video = page.video(); await context.close(); await video.saveAs(path.join(out, `${mode}-death-and-settling.webm`));
  await browser.close(); fs.rmSync(path.join(out, '.recording'), {recursive:true, force:true});
  console.log(JSON.stringify({errors, telemetry}, null, 2));
})().catch(e => { console.error(e); process.exit(1); });

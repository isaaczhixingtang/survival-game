const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: path.join(__dirname, '.recording'), size: { width: 1280, height: 900 } } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Step rendering to keep the player still while interacting with the real chest UI.
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto(process.env.CAPTURE_URL || 'http://localhost:3116');
  await page.waitForFunction(() => window.__gameTestAPI, null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => {
    const a = window.__gameTestAPI;
    a.startNewWorld();
    a.triggerDayCommand();
    a.camera.children.forEach(o => o.visible = false);
    a.scene.children.forEach(o => { if (o.isAmbientLight) o.intensity = 2; });
    for (const id of ['click-lock-prompt', 'ingame-settings', 'pause-menu']) {
      const el = document.getElementById(id); if (el) el.style.display = 'none';
    }
    const label = document.createElement('div');
    label.id = 'evidence-label';
    label.style = 'position:fixed;top:20px;left:20px;background:#102336ed;color:white;padding:12px 18px;border-radius:8px;font:600 17px system-ui;z-index:9999;white-space:pre-line';
    document.body.appendChild(label);
  });
  const before = {};
  for (const floor of [3, 2]) {
    before[floor] = await page.evaluate(floor => {
      const a = window.__gameTestAPI;
      const id = floor === 3 ? 'stronghold_third_floor_chest' : 'stronghold_second_floor_chest';
      const c = a.placedObjects.find(o => o.id === id);
      a.camera.position.set(524, c.pos.y + 1.6, 936.8);
      a.camera.lookAt(524, c.pos.y + 0.45, 934);
      a.renderer.render(a.scene, a.camera);
      document.getElementById('evidence-label').textContent = `Stronghold · ${floor === 3 ? 'third' : 'second'} floor\nNew world · naturally generated loot`;
      if (a.getChestAimTarget() !== c) throw new Error('Chest is inaccessible');
      return { id, position: c.pos.toArray(), baseY: a.strongholdBaseY, items: [...c.chestInventoryItems], counts: [...c.chestInventoryCounts] };
    }, floor);
    if (before[floor].items.filter(Boolean).length < 5) throw new Error('Fewer than five occupied slots');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(__dirname, `floor-${floor}-location.png`) });
    await page.keyboard.press('e');
    await page.waitForFunction(() => document.getElementById('chest-overlay').style.display === 'flex');
    await page.evaluate(() => { const a = window.__gameTestAPI; a.renderer.render(a.scene, a.camera); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(__dirname, `floor-${floor}-inventory.png`) });
    if (floor === 2) {
      await page.locator('#chest-slots-grid .inventory-slot').first().click();
      await page.waitForTimeout(500);
      await page.locator('#chest-player-inventory .inventory-slot').first().click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(__dirname, 'second-floor-loot-transferred.png') });
    }
    await page.locator('#btn-close-chest').click();
    await page.waitForTimeout(400);
  }
  const savedId = await page.evaluate(() => window.__gameTestAPI.getSavedWorlds()[0].id);
  await page.reload();
  await page.waitForFunction(() => window.__gameTestAPI, null, { polling: 100 });
  const persisted = await page.evaluate(id => {
    const a = window.__gameTestAPI; a.loadWorld(id);
    return { chests: a.placedObjects.filter(o => o.id.startsWith('stronghold_')).map(c => ({ id: c.id, items: [...c.chestInventoryItems], counts: [...c.chestInventoryCounts] })), inventory: [...a.inventoryItems], counts: [...a.inventoryCounts] };
  }, savedId);
  const second = persisted.chests.find(c => c.id === before[2].id);
  const third = persisted.chests.find(c => c.id === before[3].id);
  if (persisted.chests.length !== 2 || second.items[0] !== null || persisted.inventory[0] !== before[2].items[0] || persisted.counts[0] !== before[2].counts[0] || JSON.stringify(third.items) !== JSON.stringify(before[3].items) || errors.length) throw new Error('Reload or browser error: ' + JSON.stringify({persisted, errors}));
  fs.writeFileSync(path.join(__dirname, 'browser-verification.json'), JSON.stringify({ naturalLoot: true, steppedRendering: true, errors, before, persisted }, null, 2));
  const video = page.video();
  await context.close();
  await video.saveAs(path.join(__dirname, 'opening-and-looting.webm'));
  await browser.close();
  fs.rmSync(path.join(__dirname, '.recording'), { recursive: true, force: true });
  console.log(JSON.stringify({ errors, occupiedSlots: Object.fromEntries(Object.entries(before).map(([f,c]) => [f,c.items.filter(Boolean).length])), reloadPassed: true }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });

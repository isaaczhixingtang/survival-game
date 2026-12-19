const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: path.join(__dirname, '.recording'), size: { width: 1280, height: 900 } } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto(process.env.CAPTURE_URL || 'http://localhost:3115');
  await page.waitForFunction(() => window.__gameTestAPI, null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => {
    const a = window.__gameTestAPI;
    // Deterministic showcase world: exercise all successful independent rolls.
    a.startNewWorld();
    const chest = a.placedObjects.find(o => o.id === 'stronghold_third_floor_chest');
    const loot = a.rollStrongholdLoot(() => 0);
    loot.forEach((stack, i) => { chest.chestInventoryItems[i] = stack.type; chest.chestInventoryCounts[i] = stack.count; chest.chestInventoryDurability[i] = i < 2 ? 100 : null; });
    a.triggerDayCommand();
    a.camera.position.set(524, a.strongholdBaseY + 9.6, 936.8);
    a.camera.lookAt(524, a.strongholdBaseY + 8.45, 934);
    a.camera.children.forEach(o => o.visible = false);
    a.scene.children.forEach(o => { if (o.isAmbientLight) o.intensity = 2; });
    a.renderer.render(a.scene, a.camera);
    for (const id of ['click-lock-prompt', 'ingame-settings', 'pause-menu']) {
      const el = document.getElementById(id); if (el) el.style.display = 'none';
    }
    const label = document.createElement('div');
    label.id = 'evidence-label';
    label.style = 'position:fixed;top:20px;left:20px;background:#102336ed;color:white;padding:12px 18px;border-radius:8px;font:600 17px system-ui;z-index:9999;white-space:pre-line';
    label.textContent = 'Stronghold · third floor\nDeterministic showcase: all six loot rolls succeed';
    document.body.appendChild(label);
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(__dirname, 'third-floor-chest.png') });
  // Use the actual E-key aim interaction to open the placed chest.
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.getElementById('chest-overlay').style.display === 'flex');
  await page.evaluate(() => { const a = window.__gameTestAPI; a.renderer.render(a.scene, a.camera); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'loot-ui.png') });
  const before = await page.evaluate(() => {
    const a = window.__gameTestAPI, chest = a.placedObjects.find(o => o.id === 'stronghold_third_floor_chest');
    return { position: chest.pos.toArray(), baseY: a.strongholdBaseY, items: [...chest.chestInventoryItems], counts: [...chest.chestInventoryCounts] };
  });
  for (const slot of [2, 3, 5]) {
    await page.locator('#chest-slots-grid .inventory-slot').nth(slot).click();
    await page.waitForTimeout(350);
    await page.locator('#chest-player-inventory .inventory-slot').nth(slot).click();
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: path.join(__dirname, 'loot-transferred.png') });
  await page.locator('#btn-close-chest').click();
  await page.waitForTimeout(500);
  const savedId = await page.evaluate(() => window.__gameTestAPI.getSavedWorlds()[0].id);
  await page.reload();
  await page.waitForFunction(() => window.__gameTestAPI, null, { polling: 100 });
  const persisted = await page.evaluate(id => {
    const a = window.__gameTestAPI; a.loadWorld(id);
    const c = a.placedObjects.find(o => o.id === 'stronghold_third_floor_chest');
    return { chestItems: [...c.chestInventoryItems], inventory: [...a.inventoryItems], counts: [...a.inventoryCounts], chestCount: a.placedObjects.filter(o => o.id === c.id).length };
  }, savedId);
  if (persisted.chestCount !== 1 || persisted.inventory[2] !== 'bricks' || persisted.inventory[3] !== 'shield' || persisted.inventory[5] !== 'elementium_ore' || [2,3,5].some(i => persisted.chestItems[i] !== null)) throw new Error('Persistence verification failed');
  fs.writeFileSync(path.join(__dirname, 'browser-verification.json'), JSON.stringify({ deterministicShowcase: true, errors, before, persisted }, null, 2));
  const video = page.video();
  await context.close();
  await video.saveAs(path.join(__dirname, 'opening-and-looting.webm'));
  await browser.close();
  fs.rmSync(path.join(__dirname, '.recording'), { recursive: true, force: true });
  console.log(JSON.stringify({ errors, persisted }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });

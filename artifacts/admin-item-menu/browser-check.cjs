// Run with Playwright available in NODE_PATH; override GAME_URL and CHROMIUM_PATH as needed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = __dirname;
(async () => {
  const browser = await chromium.launch({ headless: true,
    executablePath: process.env.CHROMIUM_PATH || '/Users/isaac/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const context = await browser.newContext({ viewport: {width: 1280, height: 800}, recordVideo: {dir: path.join(out, 'raw-video'), size: {width: 1280, height: 800}} });
  const page = await context.newPage();
  const pageStarted = Date.now();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:3100');
  await page.waitForFunction(() => window.__gameTestAPI);
  await page.locator('#player-name-input').fill('IsaacT');
  await page.locator('#player-name-input').dispatchEvent('change');
  await page.locator('#btn-enter-game').click();
  await page.waitForFunction(() => window.__gameTestAPI.gameActive, null, {timeout: 60000});
  // Check gating before unlocking through the existing chat challenge.
  await page.keyboard.press('KeyE');
  assert.equal(await page.locator('#btn-admin-item-menu').isVisible(), false);
  await page.keyboard.press('KeyE');
  await page.evaluate(() => {
    for (const text of ['/admin1', 'IsaacT is cool', '1234554321567890098765']) {
      document.getElementById('chat-input').value = text;
      __gameTestAPI.sendChatMessage();
    }
  });
  assert.equal(await page.evaluate(() => __gameTestAPI.adminUnlocked), true);
  await page.waitForTimeout(800);
  const flowStart = Date.now();
  await page.keyboard.press('KeyE');
  await page.screenshot({path: path.join(out, '01-admin-inventory.png')});
  await page.waitForTimeout(800);
  await page.locator('#btn-admin-item-menu').click();
  const count = await page.locator('.admin-item-card').count();
  assert.equal(count, await page.evaluate(() => __gameTestAPI.adminItemTypes.length));
  await page.screenshot({path: path.join(out, '02-full-catalog.png')});
  await page.locator('.admin-item-card').last().scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.admin-item-card').last().isVisible(), true);
  await page.screenshot({path: path.join(out, '08-catalog-bottom.png')});
  await page.locator('.admin-item-card').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.locator('#admin-item-search').pressSequentially('IrOn', {delay: 170});
  const matches = await page.locator('.admin-item-name').allTextContents();
  assert(matches.length > 0 && matches.every(name => /iron/i.test(name)));
  // Gameplay shortcuts, including E, must remain ordinary search text.
  await page.locator('#admin-item-search').press('e');
  assert.equal(await page.locator('#admin-item-menu').isVisible(), true);
  await page.locator('#admin-item-search').press('Backspace');
  await page.screenshot({path: path.join(out, '03-search-results.png')});
  await page.waitForTimeout(800);
  await page.locator('[data-item="iron_block"]').click();
  assert.match(await page.locator('#admin-item-feedback').innerText(), /Added 64 × Iron Block/);
  await page.waitForTimeout(900);
  await page.locator('#btn-back-to-inventory').click();
  assert.equal(await page.locator('#inventory-slots-panel').isVisible(), true);
  assert(await page.evaluate(() => __gameTestAPI.hotbarItems.some((type, i) => type === 'iron_block' && __gameTestAPI.hotbarCounts[i] === 64)));
  await page.screenshot({path: path.join(out, '04-granted-inventory.png')});
  await page.waitForTimeout(1000);
  const flowEnd = Date.now();
  await page.locator('#btn-admin-item-menu').click();
  await page.locator('#admin-item-search').fill('no_such_item');
  assert.match(await page.locator('#admin-item-catalog').innerText(), /No items found/);
  await page.screenshot({path: path.join(out, '05-empty-results.png')});
  await page.locator('#admin-item-search').fill('iron pickaxe');
  await page.locator('[data-item="iron_pickaxe"]').click();
  assert(await page.evaluate(() => {
    const a = __gameTestAPI, i = a.hotbarItems.indexOf('iron_pickaxe');
    return i >= 0 && a.hotbarCounts[i] === 1 && a.hotbarDurability[i] === 250;
  }));
  await page.evaluate(() => {
    const a = __gameTestAPI;
    a.hotbarItems.fill('stone'); a.hotbarCounts.fill(64);
    a.inventoryItems.fill('stone'); a.inventoryCounts.fill(64);
  });
  await page.locator('[data-item="iron_pickaxe"]').click();
  assert.match(await page.locator('#admin-item-feedback').innerText(), /Inventory full/);
  await page.screenshot({path: path.join(out, '06-inventory-full.png')});
  assert(await page.evaluate(() => [...__gameTestAPI.hotbarItems, ...__gameTestAPI.inventoryItems].every(type => type === 'stone')));
  await page.setViewportSize({width: 390, height: 844});
  await page.locator('#admin-item-search').fill('');
  await page.screenshot({path: path.join(out, '07-mobile-catalog.png')});
  assert(await page.evaluate(() => document.getElementById('admin-item-menu').getBoundingClientRect().right <= innerWidth));
  await page.evaluate(() => __gameTestAPI.autoSaveAndExit(true));
  assert.equal(await page.evaluate(() => __gameTestAPI.adminUnlocked), false);
  assert.equal(await page.locator('#admin-item-menu').isVisible(), false);
  assert.equal(await page.locator('#large-inventory-overlay').isVisible(), false);
  const types = await page.evaluate(() => __gameTestAPI.adminItemTypes);
  const video = page.video();
  await context.close();
  await video.saveAs(path.join(out, 'admin-item-menu-raw.webm'));
  fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify({passed: true, count, catalog: types, checks: ['non-admin gating', 'all catalog entries render', 'case-insensitive live search', 'search typing does not close inventory', 'stack grant', 'Back to Inventory', 'full-durability tool', 'empty results', 'full inventory does not overwrite', 'mobile layout', 'session reset'], errors, flowStartSeconds: (flowStart - pageStarted) / 1000, flowDurationMs: flowEnd - flowStart}, null, 2));
  await browser.close();
  assert.deepEqual(errors, []);
  console.log(`PASS: ${count} catalog items; browser checks passed; screenshots and recording saved.`);
})().catch(error => {console.error(error); process.exit(1);});

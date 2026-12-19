const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  const pages = await Promise.all(contexts.map(c => c.newPage()));
  const errors = [];
  for (const p of pages) {
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await p.goto(process.env.CAPTURE_URL || 'http://localhost:3116');
    await p.waitForFunction(() => window.__gameTestAPI, null, {polling:100, timeout:60000});
    await p.evaluate(() => {
      const a = window.__gameTestAPI; a.startNewWorld();
      window.outbox = [];
      a.connection = {open:true, send: data => window.outbox.push(data), close() {}};
      a.isConnected = true;
    });
  }
  const [host, guest] = pages;
  await guest.evaluate(() => { window.__gameTestAPI.isHost = false; });
  const route = async (from, to) => {
    const packets = await from.evaluate(() => window.outbox.splice(0));
    for (const packet of packets) await to.evaluate(data => window.__gameTestAPI.handleNetworkMessage(data), packet);
  };
  await host.evaluate(() => {
    const a = window.__gameTestAPI, c = a.placedObjects.find(o => o.id === 'stronghold_second_floor_chest');
    c.chestInventoryItems.fill(null); c.chestInventoryCounts.fill(0); c.chestInventoryDurability.fill(null);
    c.chestInventoryItems[0] = 'elementium_ore'; c.chestInventoryCounts[0] = 1;
    a.sendMapToPeer(-78, -78, []);
  });
  await route(host, guest);
  await guest.evaluate(() => { const a = window.__gameTestAPI; a.openChestUI(a.placedObjects.find(o => o.id === 'stronghold_second_floor_chest')); });
  await route(guest, host); await route(host, guest);
  const guestOpened = await guest.locator('#chest-overlay').isVisible();
  await host.evaluate(() => { const a = window.__gameTestAPI; a.openChestUI(a.placedObjects.find(o => o.id === 'stronghold_second_floor_chest')); });
  const hostBlocked = !(await host.locator('#chest-overlay').isVisible());
  await guest.locator('#chest-slots-grid .inventory-slot').first().click();
  await guest.locator('#chest-player-inventory .inventory-slot').first().click();
  await route(guest, host);
  await guest.locator('#btn-close-chest').click();
  await route(guest, host);
  await host.evaluate(() => { const a = window.__gameTestAPI; a.openChestUI(a.placedObjects.find(o => o.id === 'stronghold_second_floor_chest')); });
  const hostCanOpenAfterRelease = await host.locator('#chest-overlay').isVisible();
  const hostEmpty = await host.evaluate(() => window.__gameTestAPI.placedObjects.find(o => o.id === 'stronghold_second_floor_chest').chestInventoryItems.every(x => x === null));
  const guestCount = await guest.evaluate(() => window.__gameTestAPI.countItem('elementium_ore'));
  await host.locator('#btn-close-chest').click();
  await host.evaluate(() => window.__gameTestAPI.sendMapToPeer(-78, -78, []));
  await route(host, guest);
  const resyncedEmpty = await guest.evaluate(() => window.__gameTestAPI.placedObjects.find(o => o.id === 'stronghold_second_floor_chest').chestInventoryItems.every(x => x === null));
  const result = {transport:'Two isolated browser contexts; captured PeerJS JSON messages routed through the actual game network handler', guestOpened, hostBlocked, hostCanOpenAfterRelease, hostEmpty, guestCount, resyncedEmpty, errors};
  fs.writeFileSync(path.join(__dirname, 'multiplayer-verification.json'), JSON.stringify(result,null,2));
  if (!guestOpened || !hostBlocked || !hostCanOpenAfterRelease || !hostEmpty || guestCount !== 1 || !resyncedEmpty || errors.length) throw new Error(JSON.stringify(result));
  await browser.close(); console.log(JSON.stringify(result,null,2));
})().catch(e => { console.error(e); process.exit(1); });

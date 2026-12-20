const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--use-angle=swiftshader']});
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto('http://localhost:3118');
  await page.waitForFunction(() => window.__gameTestAPI, null, {timeout:60000, polling:100});
  const count = await page.evaluate(() => {
    const a = window.__gameTestAPI; a.startNewWorld(); a.triggerDayCommand();
    a.camera.children.forEach(o => o.visible = false);
    document.querySelectorAll('body *').forEach(el => { if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden'; });
    a.camera.position.set(-3475, 30, 3922); a.camera.lookAt(-3475, 3, 3916);
    a.renderer.render(a.scene, a.camera);
    return a.placedObjects.filter(o => o.id.startsWith('capital_bed')).length;
  });
  await page.screenshot({path:path.join(__dirname,'bed-rows.png')});
  console.log(JSON.stringify({beds:count, errors}));
  await browser.close(); if(errors.length || count !== 22) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });

const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--use-angle=swiftshader']});
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await page.goto('http://localhost:3116');
  await page.waitForFunction(() => window.__gameTestAPI, null, {timeout:60000, polling:100});
  await page.evaluate(() => {
    const a = window.__gameTestAPI; a.startNewWorld(); a.triggerDayCommand();
    a.camera.children.forEach(o => o.visible = false);
    for (const id of ['click-lock-prompt','ingame-settings','pause-menu']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
  });
  for (const floor of [1,2,3]) {
    await page.evaluate(floor => {
      const a = window.__gameTestAPI;
      a.camera.position.set(520, a.strongholdBaseY + (floor-1)*4 + 1.65, 933.5);
      a.camera.lookAt(520, a.strongholdBaseY + (floor-1)*4 + 2.1, 923);
      a.renderer.render(a.scene, a.camera);
    }, floor);
    await page.screenshot({path:path.join(__dirname,`floor-${floor}.png`)});
  }
  console.log(JSON.stringify({errors}));
  await browser.close();
  if (errors.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });

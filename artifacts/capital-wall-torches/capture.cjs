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
  for (const view of ['courtyard','rear-room']) {
    await page.evaluate(view => {
      const a = window.__gameTestAPI;
      if (view === 'courtyard') { a.camera.position.set(-3480, 5, 3939); a.camera.lookAt(-3480, 5.4, 3923); }
      else { a.camera.position.set(-3480, 5, 3921.8); a.camera.lookAt(-3478, 5.4, 3910); }
      a.renderer.render(a.scene, a.camera);
    }, view);
    await page.screenshot({path:path.join(__dirname,`${view}.png`)});
  }
  console.log(JSON.stringify({errors})); await browser.close();
  if (errors.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });

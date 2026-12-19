const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
 const browser = await chromium.launch({headless:true, executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const context = await browser.newContext({viewport:{width:1280,height:900},recordVideo:{dir:path.join(__dirname,'.recording'),size:{width:1280,height:900}}});
 const page = await context.newPage(), errors=[];
 const smelting=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.goto(process.env.CAPTURE_URL || 'http://localhost:3120');
 await page.waitForFunction(()=>window.__gameTestAPI,null,{timeout:120000,polling:100});
 await page.evaluate(()=>{
  const a=window.__gameTestAPI; a.startNewWorld(); a.triggerDayCommand();
  a.inventoryItems.fill(null); a.inventoryCounts.fill(0); a.hotbarItems.fill(null); a.hotbarCounts.fill(0);
  ['gold_nugget','raw_gold','gold_lump','gold_ingot','iron_ingot','iron_block','gold_block','coal','torch'].forEach((type,i)=>{a.inventoryItems[i]=type;a.inventoryCounts[i]=i===0||i===3||i===4?9:i===7?20:2;a.addFoodToInventory(type)});
  const y=a.getTerrainHeight(30,30); window.showcaseY=y;
  const vec=a.camera.position.clone();
  window.showcaseBench=a.spawnPlacedObject('crafting_bench',vec.set(30,y,34));
  window.showcaseFurnace=a.spawnPlacedObject('furnace',vec.clone().set(32,y,34));
  a.camera.position.set(30,y+2,37);a.camera.lookAt(30,y+0.5,34);
  a.camera.children.forEach(o=>o.visible=false);
  a.scene.children.forEach(o=>{if(o.isAmbientLight)o.intensity=2});
  a.renderer.render(a.scene,a.camera);
  for(const id of ['click-lock-prompt','ingame-settings','pause-menu']){const e=document.getElementById(id);if(e)e.style.display='none'}
  const label=document.createElement('div');label.id='evidence-label';label.style='position:fixed;top:12px;left:12px;background:#102336ed;color:white;padding:12px 18px;border-radius:8px;font:600 17px system-ui;z-index:9999';document.body.appendChild(label);
  label.textContent='Gold progression · seeded showcase inventory';
  a.craftingBenchContext=window.showcaseBench;a.toggleInventoryOverlay();a.updateInventoryUI();
 });
 await page.waitForTimeout(800);await page.screenshot({path:path.join(__dirname,'items-and-recipes.png')});
 // Real recipe button starts the normal table crafting state.
 await page.locator('[onclick="craftItem(\'gold_ingot\')"]').click();
 for(let frame=0;frame<36;frame++){
  await page.evaluate(()=>{const a=window.__gameTestAPI;for(let i=0;i<3;i++)a.updateBenchCraft(.1);a.renderBenchCraft();a.renderer.render(a.scene,a.camera)});
  await page.waitForTimeout(45);
 }
 await page.screenshot({path:path.join(__dirname,'nine-nugget-crafting.png')});
 await page.evaluate(()=>{const a=window.__gameTestAPI;for(let i=0;i<20;i++)a.updateBenchCraft(.1);document.getElementById('evidence-label').textContent='9 gold nuggets → 1 gold ingot · crafting completed';a.camera.children.forEach(o=>o.visible=false);a.renderer.render(a.scene,a.camera)});
 await page.waitForTimeout(650);
 await page.evaluate(()=>{const a=window.__gameTestAPI;a.openFurnaceUI(window.showcaseFurnace);document.getElementById('furnace-quantity').value='1';document.getElementById('furnace-coal-quantity').value='10';document.getElementById('evidence-label').textContent='Furnace · gold lump → 5 raw gold → gold ingots'});
 await page.screenshot({path:path.join(__dirname,'gold-furnace-recipes.png')});
 await page.locator('[onclick="beginFurnace(\'gold_lump\')"]').click();
 for(let frame=0;frame<43;frame++){
  await page.evaluate(()=>{const a=window.__gameTestAPI;for(let i=0;i<5;i++)a.updateFurnaces(.1);if(a.furnaceInteraction)a.renderFurnaceInteraction();a.renderer.render(a.scene,a.camera)});
  await page.waitForTimeout(40);
  if(frame===35)await page.screenshot({path:path.join(__dirname,'gold-lump-smelting.png')});
 }
 smelting.push(await page.evaluate(()=>({stage:'lump_complete',rawGold:window.__gameTestAPI.countItem('raw_gold'),ingots:window.__gameTestAPI.countItem('gold_ingot')})));
 await page.evaluate(()=>{const a=window.__gameTestAPI;a.openFurnaceUI(window.showcaseFurnace);document.getElementById('furnace-quantity').value='1'});
 await page.locator('[onclick="beginFurnace(\'raw_gold\')"]').click();
 for(let frame=0;frame<43;frame++){
  await page.evaluate(()=>{const a=window.__gameTestAPI;for(let i=0;i<5;i++)a.updateFurnaces(.1);if(a.furnaceInteraction)a.renderFurnaceInteraction();a.renderer.render(a.scene,a.camera)});await page.waitForTimeout(40);
 }
 smelting.push(await page.evaluate(()=>({stage:'raw_gold_complete',rawGold:window.__gameTestAPI.countItem('raw_gold'),ingots:window.__gameTestAPI.countItem('gold_ingot')})));
 if(smelting[0].rawGold!==8||smelting[1].rawGold!==7||smelting[1].ingots!==12)throw Error('Smelting quantities failed: '+JSON.stringify(smelting));
 const placements=await page.evaluate(()=>{
  const a=window.__gameTestAPI,results=[];
  document.getElementById('evidence-label').textContent='Silver iron block and yellow gold block · placed from hotbar';
  for(const [i,type]of ['iron_block','gold_block'].entries()){
   const x=36+i*1.5,z=30,y=a.getTerrainHeight(x,z);a.camera.position.set(x,y+2.5,z+2);a.camera.lookAt(x,y,z);a.camera.updateMatrixWorld(true);
   a.hotbarItems[0]=type;a.hotbarCounts[0]=1;results.push(a.tryPlaceBlock());
  }
  const blocks=a.placedObjects.filter(o=>['iron_block','gold_block'].includes(o.type));window.showcaseBlockIds=blocks.map(o=>o.id);
  a.camera.position.set(37,a.getTerrainHeight(37,30)+2.7,34);a.camera.lookAt(36.75,a.getTerrainHeight(37,30)+.4,30);a.camera.children.forEach(o=>o.visible=false);a.renderer.render(a.scene,a.camera);
  a.saveWorld(false);return results;
 });
 if(placements.some(v=>!v))throw Error('Placement failed');
 await page.waitForTimeout(900);await page.screenshot({path:path.join(__dirname,'placed-metal-blocks.png')});
 const saved=await page.evaluate(()=>window.__gameTestAPI.getSavedWorlds()[0].id);
 await page.reload();await page.waitForFunction(()=>window.__gameTestAPI,null,{polling:100});
 const persisted=await page.evaluate(id=>{const a=window.__gameTestAPI;a.loadWorld(id);a.scene.children.forEach(o=>{if(o.isAmbientLight)o.intensity=2});const b=a.placedObjects.filter(o=>['iron_block','gold_block'].includes(o.type));window.savedBlocks=b;return b.map(o=>({type:o.type,pos:o.pos.toArray(),color:o.mesh.material.color.getHex()}))},saved);
 if(persisted.length!==2)throw Error('Reload failed');
 await page.evaluate(()=>{const a=window.__gameTestAPI;const b=window.savedBlocks; a.camera.position.set(37,a.getTerrainHeight(37,30)+2.7,34);a.camera.lookAt(36.75,a.getTerrainHeight(37,30)+.4,30);for(const id of ['click-lock-prompt'])document.getElementById(id).style.display='none';a.camera.children.forEach(o=>o.visible=false);a.renderer.render(a.scene,a.camera)});
 for(let i=0;i<2;i++){
  await page.evaluate(i=>{const a=window.__gameTestAPI;a.minePlacedObject(window.savedBlocks[i]);a.renderer.render(a.scene,a.camera)},i);await page.waitForTimeout(650);
 }
 const recovered=await page.evaluate(()=>window.__gameTestAPI.droppedFoods.filter(o=>['iron_block','gold_block'].includes(o.type)).map(o=>o.type));
 await page.screenshot({path:path.join(__dirname,'recovered-metal-blocks.png')});
 if(recovered.length!==2)throw Error('Recovery failed');
 fs.writeFileSync(path.join(__dirname,'browser-verification.json'),JSON.stringify({seededShowcase:true,steppedAnimation:true,errors,smelting,placements,persisted,recovered},null,2));
 const video=page.video();await context.close();await video.saveAs(path.join(__dirname,'gold-progression.webm'));await browser.close();fs.rmSync(path.join(__dirname,'.recording'),{recursive:true,force:true});
 console.log({errors,placements,persisted,recovered});
})().catch(e=>{console.error(e);process.exit(1)});

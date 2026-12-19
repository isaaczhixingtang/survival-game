const {chromium}=require('playwright');
const fs=require('fs'); const path=require('path');
const out=process.cwd()+'/artifacts/admin-controls';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl']});
 const context=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out+'/raw-video',size:{width:1280,height:800}}});
 const page=await context.newPage();
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 await page.goto(process.env.GAME_URL || 'http://127.0.0.1:3117'); await page.waitForFunction(()=>window.__gameTestAPI);
 await page.locator('#player-name-input').fill('IsaacT');
 await page.locator('#player-name-input').dispatchEvent('change');
 await page.locator('#btn-enter-game').click();
 await page.waitForFunction(()=>window.__gameTestAPI.gameActive,{},{timeout:60000});
 console.log('started',await page.evaluate(()=>({name:__gameTestAPI.myAppearance.name,mode:__gameTestAPI.currentGameMode,cheats:__gameTestAPI.cheatsEnabled})));
 await page.waitForTimeout(1200);
 async function say(text){
   await page.keyboard.press('KeyT');
   await page.locator('#chat-input').waitFor({state:'visible'});
   await page.locator('#chat-input').fill(text);
   await page.keyboard.press('Enter');
   await page.waitForTimeout(700);
 }
 await say('/admin1'); await page.screenshot({path:out+'/01-fruit-challenge.png'});
 await say('IsaacT is cool'); await page.screenshot({path:out+'/02-password-challenge.png'});
 await say('1234554321567890098765');
 if(!await page.evaluate(()=>__gameTestAPI.adminUnlocked))throw Error('unlock failed');
 await page.screenshot({path:out+'/03-admin-unlocked.png'});
 const y=await page.evaluate(()=>__gameTestAPI.camera.position.y);
 await page.evaluate(()=>{window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));});
 await page.waitForTimeout(1500); await page.keyboard.up('Space');
 const flight=await page.evaluate(()=>({flying:__gameTestAPI.adminFlying,y:__gameTestAPI.camera.position.y}));
 console.log('flight',flight,'start y',y);
 await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
 await page.screenshot({path:out+'/04-admin-flight.png'});
 await page.keyboard.down('Shift'); await page.waitForTimeout(900); await page.keyboard.up('Shift');
 // Stage a single regular zombie close to the player for a deterministic combat demonstration.
 await page.evaluate(()=>{
   const a=__gameTestAPI; a.zombies.splice(0); a.cactusSnakes.splice(0); a.crystalLeviathans.splice(0);
   a.animals.splice(0);a.villagers.splice(0);a.bees.splice(0);
   a.camera.position.set(50,a.getTerrainHeight(50,50)+1.6,50); a.camera.rotation.set(0,0,0);
   const mesh=a.createZombieMesh(); mesh.position.set(50,a.camera.position.y-1.6,48);
   a.scene.add(mesh);const z={id:'admin-demo-zombie',type:'zombie',mesh,health:800,isDead:false,state:'standing',ry:0};a.zombies.push(z);
   window.demoZombie=z;
 });
 await page.waitForTimeout(700);
 await page.mouse.click(640,400);
 await page.waitForTimeout(700);
 console.log('combat',await page.evaluate(()=>({health:demoZombie.health,dead:demoZombie.isDead})));
 // Exercise the real damage entry points while showing health remains full.
 await page.evaluate(()=>{const a=__gameTestAPI; a.takeDamage(10000,10,10,'Killed by Opponent!');a.myBurnTime=10;a.updatePlayerBurning(1);a.cactusPoisons.push({elapsed:0,ticks:0});a.updateCactusSnakes(1);a.handleFallLanding(200,true);});
 await page.waitForTimeout(900); await page.screenshot({path:out+'/05-one-hit-and-immunity.png'});
 const result=await page.evaluate(()=>({admin:__gameTestAPI.adminUnlocked,health:__gameTestAPI.myHealth,zombieDead:demoZombie.isDead,zombieHealth:demoZombie.health,mode:__gameTestAPI.currentGameMode,cheats:__gameTestAPI.cheatsEnabled}));
 console.log('result',result);
 fs.writeFileSync(out+'/browser-results.json',JSON.stringify({flight,startY:y,...result},null,2));
 await page.waitForTimeout(1000); const video=page.video();await context.close();
 await video.saveAs(out+'/admin-demo.webm');await browser.close();
 if(!flight.flying || flight.y<=y || !result.zombieDead || result.health!==100)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});

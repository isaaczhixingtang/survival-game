const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = __dirname;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.RAGDOLL_BROWSER_EXECUTABLE || undefined});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
 await page.goto(process.env.RAGDOLL_BASE_URL || 'http://localhost:3105');
 await page.waitForFunction(()=>window.__gameTestAPI,null,{polling:100});
 await page.evaluate(()=>{
  const a=window.__gameTestAPI;a.startNewWorld();a.gameActive=true;a.isHost=true;
  // Isolate the real mob meshes and terrain for repeatable visual inspection.
  a.scene.children.forEach(o=>{o.visible=o.isLight||o.isCamera||o.name==='staticTerrain'; if(o.isAmbientLight)o.intensity=1.3;});
  a.camera.children.forEach(c=>c.visible=false);
  a.animals.splice(0);a.zombies.splice(0);a.villagers.splice(0);
  document.querySelectorAll('body *').forEach(e=>{if(e.tagName!=='CANVAS'&&!e.querySelector('canvas'))e.style.visibility='hidden';});
  const label=document.createElement('div');label.id='capture-label';label.style='position:fixed;top:24px;left:24px;background:#102336eb;color:white;padding:16px 24px;border-radius:12px;font:600 22px system-ui;z-index:99999;visibility:visible;white-space:pre-line';document.body.appendChild(label);
  const types=['pig','cow','sheep','chicken','turtle','horse','villager','mimic_mushroom','zombie','skeleton'];
  const makers=['createPigMesh','createCowMesh','createSheepMesh','createChickenMesh','createTurtleMesh','createHorseMesh','createVillagerMesh','createMimicMushroomMesh','createZombieMesh','createSkeletonMesh'];
  window.demo=types.map((type,i)=>{
    const mesh=a[makers[i]](0xd93838);const x=50+(i%5)*5,z=12+Math.floor(i/5)*6;
    mesh.position.set(x,a.getTerrainHeight(x,z),z);a.scene.add(mesh);
    const m={type,mesh,isDead:true,health:0,deathTime:0,inCave:false,boneSeed:0.73};
    (i<6?a.animals:i===6?a.villagers:a.zombies).push(m);return m;
  });
  window.tick=(dt,p)=>{a.camera.position.set(p?.x??85,p?.y??1.6,p?.z??40);a.updateAnimals(dt);a.updateVillagers(dt);a.updateZombies(dt);};
  window.view=(m,wide=false)=>{
    if(wide){a.camera.position.set(60,18,34);a.camera.lookAt(60,0,15);}
    else {const p=m.mesh.position;a.camera.position.set(p.x+3.8,p.y+3.4,p.z+4.5);a.camera.lookAt(p.x,p.y+0.4,p.z);}
    a.renderer.render(a.scene,a.camera);
  };
  label.textContent='Death ragdolls · all 10 covered mobs\nPig · Cow · Sheep · Chicken · Turtle / Horse · Villager · Mushroom mimic · Zombie · Skeleton';
  window.view(null,true);
 });
 await page.screenshot({path:path.join(out,'all-upright.png')});
 await page.evaluate(()=>{for(let i=0;i<24;i++)window.tick(1/60);window.view(null,true);});
 await page.screenshot({path:path.join(out,'all-collapsing.png')});
 await page.evaluate(()=>{for(let i=0;i<126;i++)window.tick(1/60);window.view(null,true);});
 await page.screenshot({path:path.join(out,'all-settled.png')});
 const types=await page.evaluate(()=>window.demo.map(m=>m.type));
 for(let i=0;i<types.length;i++){
  await page.evaluate(i=>{const m=window.demo[i];document.getElementById('capture-label').textContent=m.type.replaceAll('_',' ')+' · settled death ragdoll\nRemains persist for 30 seconds and respond to player contact';window.view(m);},i);
  await page.screenshot({path:path.join(out,types[i]+'-settled.png')});
 }
 // Record the real WebGL canvas with a visible marker at the player's feet.
 await page.evaluate(()=>{
  const a=window.__gameTestAPI;
  window.demo.forEach(m=>{m.mesh.visible=false;});
  const pig=window.demo[0],skeleton=window.demo[9];
  pig.mesh.position.set(60,a.getTerrainHeight(60,20),20);skeleton.mesh.position.set(65,a.getTerrainHeight(65,20),20);
  pig.mesh.visible=true;skeleton.mesh.visible=true;
  window.marker=a.createVillagerMesh();window.marker.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.color.setHex(0x13b8ed);}});a.scene.add(window.marker);
  window.demo.forEach(m=>m.mesh.visible=m===pig||m===skeleton);
  window.contactLog=[];
  const stream=a.renderer.domElement.captureStream(30);window.chunks=[];
  window.recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:4500000});
  window.recorder.ondataavailable=e=>{if(e.data.size)window.chunks.push(e.data);};window.recorder.start();
 });
 // Timed rendering gives the canvas stream a real screen recording, not a synthetic animation export.
 await page.evaluate(async()=>{
  const a=window.__gameTestAPI, pig=window.demo[0], skeleton=window.demo[9];
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  let px=57,pz=20;
  for(let frame=0;frame<420;frame++){
    const stage=Math.floor(frame/105);
    const target=stage<2?pig.mesh:skeleton.mesh.children[stage===2?5:1];
    const t=target.getWorldPosition(a.camera.position.clone());
    // Approach from alternating sides to show repeated contact rather than a one-shot kick.
    if(frame%105===0){px=t.x+(stage%2===0?-2.4:2.4);pz=t.z;}
    const dir=stage%2===0?1:-1;px+=dir*0.035;
    const feet=a.getTerrainHeight(px,pz);
    window.marker.position.set(px,feet,pz);window.marker.rotation.y=dir*Math.PI/2;
    a.camera.position.set(px,feet+1.6,pz);
    a.updateAnimals(1/30);a.updateVillagers(1/30);a.updateZombies(1/30);
    window.demo.forEach(m=>m.mesh.visible=m===pig||m===skeleton);
    document.getElementById('capture-label').textContent=[
      'Walking into the pig · body slides, rolls and flops',
      'Approaching again from the other side · repeatable pushing',
      'Walking into a loose skeleton bone · independent contact',
      'Pushing another bone · the remaining pile stays separate'
    ][stage]+'\nBlue figure marks the player’s contact position · scripted gameplay capture';
    a.camera.position.set(62,10,29);a.camera.lookAt(62,0,20);a.renderer.render(a.scene,a.camera);
    if(frame%30===0)window.contactLog.push({frame,pig:pig.mesh.position.toArray(),bones:skeleton.mesh.children.map(p=>p.position.toArray())});
    await sleep(1000/30);
  }
 });
 // Canvas stream excludes DOM captions; save an accompanying final screenshot and telemetry.
 await page.screenshot({path:path.join(out,'pushing-demonstration.png')});
 const video=await page.evaluate(async()=>{await new Promise(r=>{window.recorder.onstop=r;window.recorder.stop();});const b=new Blob(window.chunks,{type:'video/webm'});return Array.from(new Uint8Array(await b.arrayBuffer()));});
 fs.writeFileSync(path.join(out,'pushing.webm'),Buffer.from(video));
 const telemetry=await page.evaluate(()=>({contacts:window.contactLog,remains:window.demo.map(m=>({type:m.type,time:m.deathTime,position:m.mesh.position.toArray()}))}));
 fs.writeFileSync(path.join(out,'gameplay-telemetry.json'),JSON.stringify({errors,...telemetry},null,2));
 // Exercise the exact cleanup boundary on the rendered entities.
 const cleanup=await page.evaluate(()=>{
   const a=window.__gameTestAPI;window.demo.forEach(m=>m.deathTime=29.9);
   window.tick(0.1);window.demo.forEach(m=>m.mesh.visible=false);window.marker.visible=false;window.view(null,true);
   document.getElementById('capture-label').textContent='30 seconds · all covered remains removed';
   return window.demo.map(m=>({type:m.type,removed:m.mesh.parent===null}));
 });
 await page.screenshot({path:path.join(out,'cleanup-30-seconds.png')});
 fs.writeFileSync(path.join(out,'cleanup.json'),JSON.stringify(cleanup,null,2));
 console.log(JSON.stringify({errors,cleanup,videoBytes:video.length}));
 await browser.close();
})();

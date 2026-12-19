// Two isolated browser worlds. Relay the game's JSON packets through an in-process
// test transport; this exercises serializers/receivers, not PeerJS signalling.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
(async () => {
 const browser = await chromium.launch({headless:true, executablePath: process.env.RAGDOLL_BROWSER_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const pages = [], errors = [];
 for (const role of ['host','guest']) {
  const context = await browser.newContext(); const page = await context.newPage(); pages.push(page);
  page.on('pageerror', e => errors.push({role,message:e.message}));
  await page.addInitScript(() => { window.requestAnimationFrame=()=>1; });
  await page.goto(process.env.RAGDOLL_BASE_URL || 'http://localhost:3106');
  await page.waitForFunction(()=>window.__gameTestAPI,null,{polling:100,timeout:30000});
  await page.evaluate(role=>{
   const a=window.__gameTestAPI; a.startNewWorld(); a.isHost=role==='host'; a.gameActive=true; a.camera.position.set(1000,10,1000);
   window.outgoing=[]; a.connection={open:true,send:p=>window.outgoing.push(p)}; a.isConnected=true;
   window.pose=o=>{const clean=arr=>arr.map(v=>{if(typeof v==='number'&&!Number.isFinite(v))throw new Error('Nonfinite transform');return v===0?0:v;});return {position:clean(o.position.toArray()),rotation:clean(o.rotation.toArray()),scale:clean(o.scale.toArray()),visible:o.visible,children:o.children.map(window.pose)};};
  },role);
 }
 const [host,guest]=pages;
 const relay=async(from,to)=>{const packets=await from.evaluate(()=>window.outgoing.splice(0));for(const p of packets)await to.evaluate(p=>window.__gameTestAPI.handleNetworkMessage(p),p);return packets.map(JSON.parse);};
 await host.evaluate(()=>{
  const a=window.__gameTestAPI; a.zombies.splice(0); a.bees.splice(0); a.animals.splice(0);
  const types=['creeper','stronghold_guard','house_mimic'],makers=['createCreeperMesh','createStrongholdGuardMesh','createHouseMimicMesh'];
  types.forEach((type,i)=>{const mesh=a[makers[i]]();mesh.position.set(60+i*20,a.getTerrainHeight(60+i*20,20),20);a.scene.add(mesh);a.zombies.push({id:type,type,mesh,health:1,isDead:false,ry:0});a.handleNetworkMessage(JSON.stringify({type:'damage-zombie',id:type,damage:100,kx:0,kz:0}));});
  const mesh=a.createBeeMesh();mesh.position.set(120,a.getTerrainHeight(120,20)+2,20);a.scene.add(mesh);a.bees.push({id:'bee',mesh,pos:mesh.position.clone(),hp:0});
  window.snake=a.cactusSnakes[0];window.snake.base.set(140,a.getTerrainHeight(140,20)+2,20);window.snake.head.position.copy(window.snake.base);
  window.lev=a.crystalLeviathans[0];window.lev.pos.set(180,a.getTerrainHeight(180,20)+7,20);window.lev.mesh.position.copy(window.lev.pos);
  const mimic=a.createChunkMimic({id:'chunk_mimic',x:160,y:a.getTerrainHeight(160,20)+1.6,z:20,width:3,depth:4,color:0x568344,phase:'standing',extension:1});mimic.isDead=true;mimic.health=0;
  window.tick=dt=>{a.updateZombies(dt);a.updateBees(dt);a.updateCactusSnakes(dt);a.updateCrystalLeviathans(dt);a.updateAnimals(dt);};
  window.emit=()=>{window.tick(0);a.syncSpecialRemains();window.outgoing.push(JSON.stringify({type:'chunk-sync',mimics:a.serializeChunkMimics(true)}));};
 });
 // Client melee damage reaches the host before any death snapshots exist.
 await guest.evaluate(()=>{const a=window.__gameTestAPI;a.hurtCactusSnake(a.cactusSnakes[0],100);a.hurtCrystalLeviathan(a.crystalLeviathans[0],250);});
 const requests=await relay(guest,host);
 assert.deepEqual(requests.map(p=>p.type),['damage-cactus-snake','damage-crystal-leviathan']);
 await host.evaluate(()=>{for(let i=0;i<240;i++)window.tick(1/60);});
 await new Promise(r=>setTimeout(r,80)); await host.evaluate(()=>window.emit());
 const initialPackets=await relay(host,guest);
 const types=['creeper','stronghold_guard','house_mimic','bee','cactus_snake','chunk_mimic','crystal_leviathan'];
 for(const [page,role] of [[host,'host'],[guest,'guest']]) await page.evaluate(role=>{
  const a=window.__gameTestAPI;
  window.find=type=>type==='cactus_snake'?a.cactusSnakes.find(s=>s.dead)?.mesh:type==='crystal_leviathan'?a.crystalLeviathans.find(l=>l.hp<=0)?.mesh:type==='chunk_mimic'?a.animals.find(m=>m.id===type)?.mesh:type==='bee'?(role==='host'?a.bees.find(b=>b.id==='bee')?.mesh:a.clientBees.get('bee')):role==='host'?a.zombies.find(m=>m.id===type)?.mesh:a.clientZombies.get(type);
 },role);
 const initialComparison=[];
 for(const type of types){const expected=await host.evaluate(type=>window.pose(window.find(type)),type);const actual=await guest.evaluate(type=>window.pose(window.find(type)),type);assert.deepEqual(actual,expected,type+' initial pose');initialComparison.push(type);}
 // Contact comes from the guest's feet. The host simulates the body; the guest
 // receives only transforms. Repeat contact on opposite sides of every body.
 const contacts=[];
 for(const type of types) for(const side of [-1,1]){
  const result=await host.evaluate(({type,side})=>{
   const a=window.__gameTestAPI,m=window.find(type),start=m.position.x;
   if(!window.pusher){window.pusher=a.createVillagerMesh();a.opponentGroup=window.pusher;}
   for(let i=0;i<40;i++){
    m.updateWorldMatrix(true,true);const min=m.position.clone().set(Infinity,Infinity,Infinity),max=m.position.clone().set(-Infinity,-Infinity,-Infinity);
    m.traverseVisible(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();const b=o.geometry.boundingBox;for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z]){const p=m.position.clone().set(x,y,z).applyMatrix4(o.matrixWorld);min.min(p);max.max(p);}});
    const large=Math.max(max.x-min.x,max.z-min.z)>2.3,r=Math.min(1.15,Math.max(.3,Math.min(max.x-min.x,max.z-min.z)*.5));
    const x=large?(side<0?min.x-.1:max.x+.1):(max.x+min.x)*.5+side*(r+.1),z=(max.z+min.z)*.5;
    window.pusher.position.set(x,a.getTerrainHeight(x,z),z);window.tick(1/60);
   }
   return{type,side,displacement:m.position.x-start,guestFeet:window.pusher.position.toArray()};
  },{type,side});
  assert.ok(side<0?result.displacement>.05:result.displacement<-.05,JSON.stringify(result));contacts.push(result);
 }
 await new Promise(r=>setTimeout(r,80));await host.evaluate(()=>window.emit());await relay(host,guest);
 for(const type of types){assert.deepEqual(await guest.evaluate(type=>window.pose(window.find(type)),type),await host.evaluate(type=>window.pose(window.find(type)),type),type+' pushed pose');}
 await host.evaluate(()=>{window.tick(30);});await new Promise(r=>setTimeout(r,80));await host.evaluate(()=>window.emit());const cleanupPackets=await relay(host,guest);
 const cleanup=[];
 for(const type of types){const removed=await guest.evaluate(type=>!window.find(type),type);assert.ok(removed,type+' client cleanup');cleanup.push({type,removed});}
 assert.equal(errors.length,0,JSON.stringify(errors));
 const result={transport:'Two independent Chromium contexts, real game JSON serializers and message receivers, in-process packet relay (PeerJS signalling not exercised).',initialComparison,clientDamageRequests:requests,contacts,cleanup,packetTypes:[...new Set(initialPackets.map(p=>p.type))],cleanupPacketTypes:[...new Set(cleanupPackets.map(p=>p.type))],errors};
 fs.writeFileSync(path.join(__dirname,'multiplayer-telemetry.json'),JSON.stringify(result,null,2)); console.log(JSON.stringify(result,null,2));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

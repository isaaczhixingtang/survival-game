const {chromium}=require('playwright');const fs=require('fs');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl']});
const host=await browser.newPage({viewport:{width:800,height:600}}),guest=await browser.newPage({viewport:{width:800,height:600}});
for(const page of [host,guest]){
 await page.goto(process.env.GAME_URL || 'http://127.0.0.1:3117');await page.waitForFunction(()=>window.__gameTestAPI);
 await page.evaluate(()=>{__gameTestAPI.startNewWorld();__gameTestAPI.isLocked=false;window.received=[];window.pc=new RTCPeerConnection({iceServers:[]});window.attach=channel=>{window.dc=channel;channel.onmessage=e=>{received.push(JSON.parse(e.data));__gameTestAPI.handleNetworkMessage(e.data)};__gameTestAPI.connection={get open(){return channel.readyState==='open'},send:data=>channel.send(data)};};pc.ondatachannel=e=>attach(e.channel);});
}
await guest.evaluate(()=>attach(pc.createDataChannel('game')));
const offer=await guest.evaluate(async()=>{await pc.setLocalDescription(await pc.createOffer());await new Promise(resolve=>{if(pc.iceGatheringState==='complete')resolve();else pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete')resolve()})});return pc.localDescription.toJSON()});
const answer=await host.evaluate(async offer=>{await pc.setRemoteDescription(offer);await pc.setLocalDescription(await pc.createAnswer());await new Promise(resolve=>{if(pc.iceGatheringState==='complete')resolve();else pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete')resolve()})});return pc.localDescription.toJSON()},offer);
await guest.evaluate(answer=>pc.setRemoteDescription(answer),answer);
for(const page of [host,guest])await page.waitForFunction(()=>window.dc?.readyState==='open');
await host.evaluate(()=>{const a=__gameTestAPI;a.isHost=true;a.isConnected=true;a.myAppearance.name='Steve';a.zombies.splice(0);a.animals.splice(0);a.villagers.splice(0);a.cactusSnakes.splice(0);a.crystalLeviathans.splice(0);const mesh=a.createStrongholdGuardMesh();mesh.position.set(100,8.4,99);a.scene.add(mesh);window.guard={id:'rtc-guard',type:'stronghold_guard',mesh,health:300,isDead:false};a.zombies.push(guard)});
await guest.evaluate(()=>{const a=__gameTestAPI;a.isHost=false;a.isConnected=true;a.myAppearance.name='IsaacT';a.cheatsEnabled=false;a.camera.position.set(100,10,100);a.camera.rotation.set(0,0,0);a.zombies.splice(0);a.animals.splice(0);a.villagers.splice(0);a.cactusSnakes.splice(0);a.crystalLeviathans.splice(0);a.clientZombies.clear();const mesh=a.createStrongholdGuardMesh();mesh.position.set(100,8.4,99);mesh.zombieType='stronghold_guard';a.clientZombies.set('rtc-guard',mesh);for(const text of ['/admin1','IsaacT is cool','1234554321567890098765']){document.getElementById('chat-input').value=text;a.sendChatMessage();}a.checkHit(4,5,0);});
await host.waitForFunction(()=>guard.isDead);
await host.evaluate(()=>dc.send(JSON.stringify({type:'hit',damage:99999,knockbackX:0,knockbackZ:0})));
await guest.waitForFunction(()=>received.some(m=>m.type==='hit'));
const results={transport:'Real local WebRTC data channel between two isolated Chromium pages; PeerJS signaling bypassed',host:await host.evaluate(()=>({admin:__gameTestAPI.adminUnlocked,guardDead:guard.isDead,guardHealth:guard.health,receivedChat:received.filter(m=>m.type==='chat-msg')})),guest:await guest.evaluate(()=>({admin:__gameTestAPI.adminUnlocked,health:__gameTestAPI.myHealth,cheats:__gameTestAPI.cheatsEnabled}))};
console.log(JSON.stringify(results,null,2));fs.writeFileSync(process.cwd()+'/artifacts/admin-controls/multiplayer-results.json',JSON.stringify(results,null,2));
await browser.close();if(!results.host.guardDead||results.host.admin||results.host.receivedChat.length||results.guest.health!==100||!results.guest.admin)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});

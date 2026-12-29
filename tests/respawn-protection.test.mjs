import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function extract(name) {
  const start=source.indexOf(`function ${name}()`); assert.notEqual(start,-1);
  let pos=source.indexOf('{',start), depth=1, end=pos+1;
  while(depth && end<source.length){if(source[end]==='{')depth++;else if(source[end]==='}')depth--;end++;}
  return source.slice(start,end);
}
function setup(which){
  let now=10000; const player={position:{x:0,z:0,set(x,y,z){this.x=x;this.z=z;}}};
  const boss={position:{x:0,y:0,z:0},rotation:{y:0},material:{},userData:{kind:'geul',hp:20,maxHp:20,phase:1,speed:0,lastAttack:0}};
  const enemy={position:{x:0,y:0,z:0},userData:{hp:3,speed:0,lastAttack:0},visible:true};
  const c={Date:{now:()=>now},Math,player,playerHP:20,respawnProtectedUntil:0,bossActive:true,bossMesh:boss,enemyMeshes:[enemy],adventureTalking:false,isMoving:true,targetMarker:{visible:true},currentMap:'cave',uiHint:{},uiEnemyWarning:{style:{}},targetX:0,targetZ:0,updateHealthUI(){},resetGeulAfterDefeat(){},setTimeout(){}};
  vm.createContext(c);vm.runInContext(extract('resetPursuersAfterDefeat'),c);vm.runInContext(extract(which),c);return {c,boss,enemy,setNow(n){now=n},run(){c[which]()}};
}
test('boss defeat protects respawn from boss and regular enemies for three seconds',()=>{
 const x=setup('updateBoss'); x.run(); assert.equal(x.c.playerHP,50);assert.equal(x.c.respawnProtectedUntil,13000);
 x.c.player.position.x=0;x.c.player.position.z=0;x.setNow(12000);x.run();assert.equal(x.c.playerHP,50);
 vm.runInContext(extract('updateEnemies'),x.c);x.c.updateEnemies();assert.equal(x.c.playerHP,50);
 x.setNow(13001);x.enemy.position.x=0.5;x.enemy.position.z=0;x.run();assert.equal(x.c.playerHP,30);x.c.updateEnemies();assert.equal(x.c.playerHP,15);
});
test('regular enemy defeat also protects from both damage sources',()=>{
 const x=setup('updateEnemies');x.c.playerHP=15;x.run();assert.equal(x.c.playerHP,50);assert.equal(x.c.respawnProtectedUntil,13000);
 x.c.player.position.x=0;x.c.player.position.z=0;x.setNow(12000);x.run();assert.equal(x.c.playerHP,50);
 vm.runInContext(extract('updateBoss'),x.c);x.c.updateBoss();assert.equal(x.c.playerHP,50);
 x.setNow(13001);x.enemy.position.x=0.5;x.enemy.position.z=0;x.run();assert.equal(x.c.playerHP,35);
});

test('both defeat paths clear stale movement and target marker at respawn',()=>{
  for (const which of ['updateBoss','updateEnemies']) {
    const x=setup(which); if(which==='updateEnemies') x.c.playerHP=15;
    x.c.targetX=12; x.c.targetZ=9; x.c.isMoving=true; x.c.targetMarker.visible=true;
    x.run();
    assert.equal(x.c.playerHP,50); assert.equal(x.c.player.position.x,-6); assert.equal(x.c.player.position.z,0);
    assert.equal(x.c.targetX,-6); assert.equal(x.c.targetZ,0);
    assert.equal(x.c.isMoving,false); assert.equal(x.c.targetMarker.visible,false);
  }
});

// These run the real combat update functions with a controlled clock and mesh state.
test('both death paths reset all living pursuers to authored spawns without changing combat state',()=>{
  for (const which of ['updateBoss','updateEnemies']) {
    const x=setup(which), c=x.c;
    Object.assign(x.boss.userData,{spawnX:-4,spawnZ:2,hp:7,phase:2,speed:0});
    Object.assign(x.enemy.userData,{spawnX:0,spawnZ:-5,speed:0});
    const second={position:{x:0,y:0,z:0},userData:{hp:2,speed:0,lastAttack:0,spawnX:5,spawnZ:3}};
    const dead={position:{x:1,y:0,z:1},userData:{hp:0,spawnX:-2,spawnZ:6}};
    c.enemyMeshes.push(second,dead); c.playerHP=which==='updateBoss'?20:15;
    x.run();
    assert.deepEqual([c.player.position.x,c.player.position.z,c.playerHP],[-6,0,50]);
    assert.deepEqual([x.boss.position.x,x.boss.position.z],[-4,2]);
    assert.deepEqual([x.enemy.position.x,x.enemy.position.z],[0,-5]);
    assert.deepEqual([second.position.x,second.position.z],[5,3]);
    assert.deepEqual([dead.position.x,dead.position.z],[1,1]);
    assert.equal(x.boss.userData.hp,7); assert.equal(x.boss.userData.phase,2); assert.equal(c.bossActive,true);
    assert.equal(c.respawnProtectedUntil,13000);
    // The authored points are inside the cave and not on any of its wall tiles.
    const wall=[[-4,-4],[-4,-3],[-4,-2],[0,3],[0,4],[0,5],[3,-5],[3,-4],[3,-3]];
    for(const m of [x.boss,x.enemy,second]) {
      assert.ok(Math.abs(m.position.x)<8 && Math.abs(m.position.z)<8);
      assert.ok(!wall.some(([a,b])=>a===m.position.x&&b===m.position.z));
    }
  }
});

test('controlled combat clock: protected before expiry, both damage sources work at expiry',()=>{
 for (const which of ['updateBoss','updateEnemies']) {
   const x=setup(which), c=x.c;
   Object.assign(x.boss.userData,{spawnX:-4,spawnZ:2,speed:0});
   Object.assign(x.enemy.userData,{spawnX:0,spawnZ:-5,speed:0});
   c.playerHP=which==='updateBoss'?20:15; x.run();
   vm.runInContext(extract(which==='updateBoss'?'updateEnemies':'updateBoss'),c);
   // Force close contact to isolate the timer from movement and spawn distance.
   Object.assign(x.boss.position,{x:-5.5,z:0}); Object.assign(x.enemy.position,{x:-5.5,z:0});
   x.setNow(12999); c.updateBoss(); c.updateEnemies(); assert.equal(c.playerHP,50);
   x.setNow(13000); c.updateBoss(); assert.equal(c.playerHP,30);
   c.updateEnemies(); assert.equal(c.playerHP,15);
 }
});

test('overlapping enemy cannot generate NaN position during protection',()=>{
 const x=setup('updateEnemies'); x.c.respawnProtectedUntil=13000; x.run();
 assert.ok(Number.isFinite(x.enemy.position.x)); assert.ok(Number.isFinite(x.enemy.position.z));
});

test('pursuit clock after death: original spawn points preserve a safe initial escape interval',()=>{
 const x=setup('updateBoss'),c=x.c;
 Object.assign(x.boss.userData,{spawnX:-4,spawnZ:2,speed:0.03});
 Object.assign(x.enemy.userData,{spawnX:0,spawnZ:-5,speed:0.02});
 x.run(); vm.runInContext(extract('updateEnemies'),c);
 const trace=[];
 for(let ms=0;ms<=3000;ms+=100){ x.setNow(10000+ms); c.updateBoss();c.updateEnemies();if(ms%1000===0)trace.push([ms,c.playerHP,Math.hypot(x.boss.position.x+6,x.boss.position.z).toFixed(2)]); }
 assert.equal(trace[0][1],50); assert.equal(trace[2][1],50);
 console.log('controlled-update trace [ms, hp, boss distance]:',JSON.stringify(trace));
});

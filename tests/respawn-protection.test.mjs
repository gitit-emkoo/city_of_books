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
  vm.createContext(c);vm.runInContext(extract(which),c);return {c,boss,enemy,setNow(n){now=n},run(){c[which]()}};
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

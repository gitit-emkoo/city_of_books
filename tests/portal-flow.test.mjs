import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

// Execute the actual game's portal branch and travelRoute, not a reimplementation.
const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function extract(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `source markers: ${start}`);
  return source.slice(a,b);
}
const travel = extract('function travelRoute(route) {', '\nfunction buildHouse()');
const flow = extract('let routeChangedThisFrame = false;\n    if (routeTransitionLocked && activeRoutePortals.every', 'if (currentMap===\'cave\'&&!legendaryBookObj');
function setup(map, routes, position) {
  const calls = [];
  const ctx = { currentMap: map, activeRoutePortals: routes, routeTransitionLocked: false,
    player: { position: new THREE.Vector3(...position) }, isMoving: true, targetMarker: {visible:true},
    villagePortal: {position:new THREE.Vector3(8,1.5,0)},
    cavePortal: {position:new THREE.Vector3(-8,1.5,0)},
    housePortal: {position:new THREE.Vector3(-8,1.5,0)},
    legendaryBookObj: {position:new THREE.Vector3(99,0,99),userData:{}}, calls };
  for (const name of ['buildVillage','buildCave','buildRouteArea','buildHouse']) ctx[name] = () => {
    calls.push(name); ctx.activeRoutePortals = []; ctx.player.position.set(0,.8,0);
    if (name === 'buildVillage') {ctx.villagePortal.position.set(8,1.5,0);ctx.housePortal.position.set(-8,1.5,0)}
    if (name === 'buildCave') ctx.cavePortal.position.set(-8,1.5,0);
    if (name === 'buildHouse') ctx.housePortal.position.set(-6,1.5,0);
  };
  vm.createContext(ctx); vm.runInContext(travel,ctx);
  ctx.tick = () => vm.runInContext(`{${flow}}`,ctx);
  return ctx;
}
const route = (x,z,destination,spawnX,spawnZ) => ({portal:{position:new THREE.Vector3(x,1.5,z)},destination,spawnX,spawnZ});
test('route to cave must not immediately trigger its legacy exit in same frame', () => {
  const ctx=setup('cave2',[route(-8,0,'cave',6,-5)],[-8,.8,0]);
  // A route can in general spawn near a legacy portal: a same-frame transition is never legitimate.
  ctx.activeRoutePortals[0].spawnX=-8;ctx.activeRoutePortals[0].spawnZ=0;
  ctx.tick(); assert.equal(ctx.currentMap,'cave'); assert.deepEqual(ctx.calls,['buildCave']);
});
test('route to village must not immediately trigger legacy house portal in same frame', () => {
  const ctx=setup('cave2',[route(0,8,'village',-8,0)],[0,.8,8]);
  ctx.tick(); assert.equal(ctx.currentMap,'village'); assert.deepEqual(ctx.calls,['buildVillage']);
});
test('a lock prevents another route until all route portals are left', () => {
  const ctx=setup('cave2',[route(-8,0,'cave3',-6,0)],[-8,.8,0]);
  ctx.routeTransitionLocked=true; ctx.tick();assert.equal(ctx.calls.length,0);assert.equal(ctx.routeTransitionLocked,true);
  ctx.player.position.set(-5,.8,0);ctx.tick();assert.equal(ctx.routeTransitionLocked,false);
  ctx.player.position.set(-8,.8,0);ctx.tick();assert.equal(ctx.currentMap,'cave3');
});
test('legacy exits and entrances still execute from their map', () => {
  for (const [map,pos,expected] of [['village',[8,.8,0],'buildCave'],['village',[-8,.8,0],'buildHouse'],['cave',[-8,.8,0],'buildVillage'],['house',[-8,.8,0],'buildVillage']]) {
    const c=setup(map,[],pos);c.tick();assert.equal(c.calls[0],expected);
  }
});

test('actual configured route table has reciprocal destinations and intended spawns', () => {
  const village=extract('function buildVillage() {','function buildCave()');
  const cave=extract('function buildCave() {','function addRoutePortal(');
  const areas=extract('function buildRouteArea(id) {','function travelRoute(');
  const found=[];
  const scan=(text,from)=>{for(const m of text.matchAll(/addRoutePortal\((-?\d+),\s*(-?\d+),\s*'([^']+)',\s*(-?\d+),\s*(-?\d+),/g)) found.push([from,+m[1],+m[2],m[3],+m[4],+m[5]])};
  scan(village,'village');scan(cave,'cave');
  scan(areas.slice(areas.indexOf('if (seaside)'),areas.indexOf('} else {')),'seaside');
  for (const [id,next] of [['cave2',"} else if (id === 'cave3')"],['cave3','} else {'],['cave4',null]]) {
    let a=id==='cave4'?areas.indexOf("} else {",areas.indexOf("id === 'cave3'"))+8:areas.indexOf(`id === '${id}'`);
    let b=next?areas.indexOf(next,a+1):areas.indexOf('player.position',a);
    assert.ok(a>=0&&b>a, `${id}: ${a} ${b}`);scan(areas.slice(a,b),id);
  }
  const expected=[['village',0,-8,'cave2',0,6],['cave',6,-7,'cave2',-6,0],['seaside',-8,0,'cave4',6,0],['cave2',-8,0,'cave',6,-5],['cave2',0,8,'village',0,-6],['cave2',8,0,'cave3',-6,0],['cave3',-8,0,'cave2',6,0],['cave3',8,0,'cave4',-6,0],['cave4',-8,0,'cave3',6,0],['cave4',8,0,'seaside',-6,0]];
  assert.deepEqual(found,expected);
  for(const [from,, ,to,x,z] of found) {
    const back=found.find(r=>r[0]===to && r[3]===from); assert.ok(back,`${from} -> ${to}`);
    const d=new THREE.Vector3(x,.8,z).distanceTo(new THREE.Vector3(back[1],1.5,back[2]));
    assert.ok(d>1.7,`${from} -> ${to}: ${d}`);
  }
});

test('actual collision function: cave1 portal is in range without intersecting north wall', () => {
 const collision=extract('function checkCollision(x, z) {','// =========================');
 const wall=new THREE.Mesh(new THREE.BoxGeometry(1,1.5,1));wall.position.set(6,.75,-8);wall.updateMatrixWorld();
 const ctx={THREE,player:{position:new THREE.Vector3(6,.8,-6.1)},outsideVillage:()=>false,getCollidables:()=>[wall]};
 vm.createContext(ctx);vm.runInContext(collision,ctx);
 assert.equal(ctx.checkCollision(6,-6.1),false);
 assert.equal(ctx.checkCollision(6,-7.2),true);
 assert.ok(ctx.player.position.distanceTo(new THREE.Vector3(6,1.5,-7))<1.5);
});

test('actual collision and proximity functions preserve villagers and shop buildings', () => {
 const get=extract('function getCollidables() {','// Village tiles span');
 const outside=extract('function outsideVillage(x, z) {','// =========================');
 const near=extract('function checkNearNPC()','let nearBookshelfFurniture');
 const npc=new THREE.Mesh(new THREE.PlaneGeometry(4,4));npc.position.set(0,.8,0);npc.updateMatrixWorld();
 const building=new THREE.Mesh(new THREE.BoxGeometry(2,2,2));building.position.set(5,1,0);building.userData={type:'building',label:'bookstore'};building.updateMatrixWorld();
 const ctx={THREE,scene:{traverse:fn=>[npc,building].forEach(fn)},player:{position:new THREE.Vector3(0,.8,0)},targetMarker:{},villagePortal:{},cavePortal:{},housePortal:{},npcMeshes:{writer:npc},buildingMeshes:[building],bookshelfFurniture:null,bookshelfBlocking:false,wallGeo:{},currentMap:'village',nearNpcKey:null,nearBuilding:null};
 vm.createContext(ctx);vm.runInContext(get+outside+near,ctx);
 assert.equal(ctx.checkCollision(0,0),true);assert.equal(ctx.checkCollision(1,0),false);assert.equal(ctx.checkCollision(5,0),true);
 ctx.checkNearNPC();assert.equal(ctx.nearNpcKey,'writer');ctx.player.position.set(5,.8,0);ctx.checkNearBuilding();assert.equal(ctx.nearBuilding,'bookstore');
});

test('actual cave book branch remains active in the same frame as a route transition', () => {
  for (const bossDefeated of [false, true]) {
    const ctx = setup('cave2', [route(-8,0,'cave',6,-5)], [-8,.8,0]);
    ctx.legendaryBookObj.position.set(6,.8,-5);
    ctx.questState = {bossDefeated};
    ctx.inventory = [];
    ctx.uiHint = {textContent:''};
    ctx.addToInventory = item => { ctx.inventory.push({itemId:item}); return true; };
    ctx.scene = {remove: () => ctx.calls.push('removeBook')};
    ctx.removeEmojiForMesh = () => ctx.calls.push('removeEmoji');
    ctx.checkQuestProgress = () => ctx.calls.push('checkQuest');
    ctx.tick();
    assert.equal(ctx.currentMap, 'cave');
    assert.equal(ctx.calls[0], 'buildCave');
    if (bossDefeated) {
      assert.equal(ctx.legendaryBookObj.userData.collected, true);
      assert.equal(ctx.inventory[0].itemId, 'legendary_book');
      assert.deepEqual(ctx.calls.slice(1), ['removeBook','removeEmoji','checkQuest']);
    } else {
      assert.equal(ctx.legendaryBookObj.userData.collected, undefined);
      assert.equal(ctx.inventory.length, 0);
      assert.match(ctx.uiHint.textContent, /보스/);
    }
  }
});

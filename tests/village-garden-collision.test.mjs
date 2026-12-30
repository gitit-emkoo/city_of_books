import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

const source = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const extract = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const village = extract('function buildVillage() {', 'function buildCave() {');
const placement = village.match(/\[\[-5,-3\],\[-5,-2\],\[-5,-1\]\]\.forEach\(\(\[x,z\]\) => \{[\s\S]*?\}\);/);
assert.ok(placement, 'village garden walls remain explicitly placed');
function setup(map) {
  const scene = new THREE.Scene();
  const wallGeo = new THREE.BoxGeometry(1,1.5,1);
  const makeWall = (x,z) => { const m = new THREE.Mesh(wallGeo); m.position.set(x,.85,z); scene.add(m); return m; };
  vm.runInNewContext(placement[0], {makeWall});
  const context = {THREE,scene,wallGeo,currentMap:map,player:{position:new THREE.Vector3(0,.8,0)},targetMarker:{},villagePortal:{},cavePortal:{},housePortal:{},npcMeshes:{},bookshelfFurniture:null,bookshelfBlocking:false};
  vm.createContext(context);
  vm.runInContext(extract('function getCollidables() {', 'let nearNpcKey = null;'),context);
  return {context,makeWall,scene};
}
test('garden approach passes original three wall positions, with artwork retained',()=>{
  const {context,scene}=setup('village');
  assert.equal(scene.children.length,3);
  for(const z of [-3,-2,-1]) assert.equal(context.checkCollision(-5,z),false);
  assert.equal(context.checkCollision(-4.15,-3.6),false);
});
test('ordinary cave and route walls remain collidable',()=>{
  for(const map of ['cave','cave2','cave3','cave4']) {
    const {context,makeWall}=setup(map); makeWall(2,2);
    assert.equal(context.checkCollision(2,2),true,map);
  }
});
test('village edge still blocks while its interior remains accessible',()=>{
  const {context}=setup('village');
  for(const [x,z] of [[-10.11,0],[9.11,0],[0,-10.11],[0,9.11]]) assert.equal(context.checkCollision(x,z),true);
  for(const [x,z] of [[-10.1,0],[9.1,0],[0,-10.1],[0,9.1]]) assert.equal(context.checkCollision(x,z),false);
});

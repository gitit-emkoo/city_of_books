import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
const source = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const scene = new THREE.Scene();
const player = {position:new THREE.Vector3(0,.8,0)};
const placed=[];
const ctx = {THREE,scene,player,wallGeo:new THREE.BoxGeometry(1,1,1),currentMap:'village',targetMarker:{},villagePortal:{},cavePortal:{},housePortal:{},npcMeshes:{},bookshelfFurniture:null,bookshelfBlocking:false,conceptHouses:{matthew:{}},placeConcept:(...args)=>placed.push(args)};
vm.createContext(ctx);
const house=source.slice(source.indexOf('function placeMatthewHouse()'),source.indexOf('function adventureVillage()'));
const collision=source.slice(source.indexOf('function getCollidables() {'),source.indexOf('let nearNpcKey = null;'));
vm.runInContext(house+'\n'+collision,ctx);
ctx.placeMatthewHouse();
test('Matthew artwork is retained and only its body is collidable',()=>{
 assert.equal(placed.length,1); assert.equal(scene.children.length,1);
 assert.equal(scene.children[0].material.visible,false);
 assert.equal(scene.children[0].userData.houseBody,'matthew');
 for(const [x,z] of [[-7,-7],[-6.2,-7],[-7,-6.2],[-7.8,-7],[-7,-7.8]]) assert.equal(ctx.checkCollision(x,z),true,`${x},${z}`);
});
test('nearby garden approaches stay open outside body and player margin',()=>{
 for(const [x,z] of [[-5,-6.8],[-6,-5.5],[-8.4,-7],[-7,-8.4],[-5,-3]]) assert.equal(ctx.checkCollision(x,z),false,`${x},${z}`);
});
test('movement toward house is stopped on all four sides without trapping nearby walkways',()=>{
 for(const [x,z,dx,dz] of [[-5,-7,-.05,0],[-9,-7,.05,0],[-7,-5,0,-.05],[-7,-9,0,.05]]){
   let px=x,pz=z; assert.equal(ctx.checkCollision(px,pz),false);
   for(let i=0;i<60;i++){if(ctx.checkCollision(px+dx,pz+dz)) break;px+=dx;pz+=dz;}
   assert.equal(ctx.checkCollision(px+dx,pz+dz),true);
   assert.ok(Math.max(Math.abs(px+7),Math.abs(pz+7))>=1.299);
 }
});

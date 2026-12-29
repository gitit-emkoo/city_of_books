import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const start = source.indexOf('function showWalkFrame(direction, frame)');
const end = source.indexOf('\nconst targetMarkerGeo', start);
assert.ok(start >= 0 && end > start);
const code = source.slice(start, end);
function harness() {
  const vector = () => ({ x: 0, y: 0, set(x,y) { this.x=x; this.y=y; } });
  const walkTexture={repeat:vector(),offset:vector()};
  const frontWalkTexture={repeat:vector(),offset:vector()};
  const blinkTexture={};
  const scale={x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z;}};
  const walkSprite={material:{map:null},scale};
  const math=Object.create(Math); math.random=()=>0;
  const ctx={walkTexture,frontWalkTexture,blinkTexture,walkSprite,walkDirection:0,walkFrame:0,walkFrameTime:0,blinkEnd:0,nextBlink:2500,blinkReady:true,frontWalkReady:true,Math:math};
  vm.createContext(ctx); vm.runInContext(code,ctx); return ctx;
}

test('idle breathing stays within its intended scale range; walking stops it',()=>{
  const c=harness(); let lo=Infinity,hi=-Infinity;
  for(let now=1;now<=5000;now+=5){c.updatePlayerAppearance(now,false);lo=Math.min(lo,c.walkSprite.scale.y);hi=Math.max(hi,c.walkSprite.scale.y);assert.equal(c.walkSprite.scale.x,2.1);}
  assert.ok(lo>=3.15*0.988-1e-12); assert.ok(hi<=3.15*1.012+1e-12);
  assert.ok(lo<3.15 && hi>3.15); c.updatePlayerAppearance(5100,true); assert.equal(c.walkSprite.scale.y,3.15);
});

test('sprite anchor places the estimated sole at the fixed scaling pivot',()=>{
  assert.match(source,/walkSprite\.center\.y\s*=\s*1\s*-\s*547\s*\/\s*576/);
  assert.match(source,/walkSprite\.position\.y\s*=\s*0\.75\s*-\s*3\.15\s*\*\s*\(547\s*\/\s*576\s*-\s*0\.5\)/);
  const center=1-547/576; const sole=1-547/576;
  for(const s of [3.15*0.988,3.15,3.15*1.012]) assert.equal((sole-center)*s,0);
});

test('front idle blink starts, ends and respects missing texture and other directions',()=>{
  const c=harness(); c.updatePlayerAppearance(2499,false); assert.equal(c.walkSprite.material.map,c.walkTexture);
  c.updatePlayerAppearance(2500,false); assert.equal(c.walkSprite.material.map,c.blinkTexture);
  c.updatePlayerAppearance(2639,false); assert.equal(c.walkSprite.material.map,c.blinkTexture);
  c.updatePlayerAppearance(2640,false); assert.equal(c.walkSprite.material.map,c.walkTexture);
  for(let direction=1;direction<8;direction++){const d=harness();d.walkDirection=direction;d.updatePlayerAppearance(2500,false);assert.equal(d.walkSprite.material.map,d.walkTexture);}
  const d=harness();d.blinkReady=false;d.updatePlayerAppearance(2500,false);assert.equal(d.walkSprite.material.map,d.walkTexture);
});

test('walking interrupts blink and selects front walking frames, stopping resets frame',()=>{
  const c=harness();c.updatePlayerAppearance(2500,false);assert.equal(c.walkSprite.material.map,c.blinkTexture);
  c.updatePlayerAppearance(2510,true);assert.equal(c.blinkEnd,0);assert.equal(c.walkSprite.material.map,c.frontWalkTexture);
  c.updatePlayerAppearance(2650,true);assert.equal(c.walkFrame,1);
  c.updatePlayerAppearance(2660,false);assert.equal(c.walkFrame,0);assert.equal(c.walkSprite.material.map,c.walkTexture);
});

test('ordinary dialogue and other modal states gate movement in the animation call',()=>{
  assert.match(source,/updatePlayerAppearance\(performance\.now\(\),\s*isMoving\s*&&\s*!isDialogueActive\s*&&\s*!duelActive\s*&&\s*!isBookshelfOpen\s*&&\s*!isShopOpen\)/);
  const c=harness(); const effectiveMoving=(moving,dialog)=>moving&&!dialog;
  c.updatePlayerAppearance(2500,effectiveMoving(true,true));assert.equal(c.walkSprite.material.map,c.blinkTexture);
  c.updatePlayerAppearance(2510,effectiveMoving(true,false));assert.equal(c.walkSprite.material.map,c.frontWalkTexture);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const front = readFileSync(new URL('../public/city_of_books_walk_front_atlas.png', import.meta.url));
test('restored atlas is the verified original and has the expected grid', () => {
  assert.equal(createHash('sha256').update(front).digest('hex'), '6cbe19d941c326c3b6b533edb7123eb1846121ec48dbb81fe0d66acb7d6f39f3');
  assert.equal(front.readUInt32BE(16), 1536); assert.equal(front.readUInt32BE(20), 4608);
});
const start = source.indexOf('function showWalkFrame(direction, frame)');
const end = source.indexOf('\nconst targetMarkerGeo', start);
assert.ok(start >= 0 && end > start);
const code = source.slice(start, end);
function harness() {
 const v = () => ({x:0,y:0,set(x,y) {this.x=x;this.y=y;}});
 const walkTexture={repeat:v(), offset:v()}, frontWalkTexture={repeat:v(), offset:v()}, blinkTexture={};
 const walkSprite={material:{map:null},scale:{set(){}}};
 const ctx={walkTexture, frontWalkTexture, blinkTexture, walkSprite, walkDirection:0, walkFrame:0, walkFrameTime:0, blinkEnd:0, nextBlink:999999, blinkReady:true, frontWalkReady:true, Math};
 vm.createContext(ctx); vm.runInContext(code,ctx); return ctx;
}
test('front uses the four frames of the top row only while moving', () => {
 const c=harness();
 for (let frame=0;frame<4;frame++) { c.showWalkFrame(0,frame); assert.equal(c.frontWalkTexture.offset.x,frame/4); assert.equal(c.frontWalkTexture.offset.y,7/8); }
 c.updatePlayerAppearance(1000,true); assert.equal(c.walkSprite.material.map,c.frontWalkTexture);
 c.updatePlayerAppearance(1140,true); assert.equal(c.frontWalkTexture.offset.x,1/4);
 c.updatePlayerAppearance(1280,true); assert.equal(c.frontWalkTexture.offset.x,2/4);
 c.updatePlayerAppearance(1420,true); assert.equal(c.frontWalkTexture.offset.x,3/4);
 c.updatePlayerAppearance(1560,true); assert.equal(c.frontWalkTexture.offset.x,0);
 c.updatePlayerAppearance(1600,false); assert.equal(c.walkSprite.material.map,c.walkTexture); assert.equal(c.walkFrame,0);
});
test('other directions and missing front texture keep the prior walk texture', () => {
 const c=harness(); for(let direction=1;direction<8;direction++){ c.walkDirection=direction; c.updatePlayerAppearance(1000+direction*140,true); assert.equal(c.walkSprite.material.map,c.walkTexture); }
 c.walkDirection=0; c.frontWalkReady=false; c.updatePlayerAppearance(3000,true); assert.equal(c.walkSprite.material.map,c.walkTexture);
});

test('fractional frame time is preserved instead of accumulating scheduling drift', () => {
 const c=harness(); c.updatePlayerAppearance(1000,true); c.updatePlayerAppearance(1155,true);
 assert.equal(c.walkFrame,1); assert.equal(c.walkFrameTime,1140);
 c.updatePlayerAppearance(1280,true); assert.equal(c.walkFrame,2); assert.equal(c.walkFrameTime,1280);
 c.updatePlayerAppearance(1601,true); assert.equal(c.walkFrame,0); assert.equal(c.walkFrameTime,1560);
 c.updatePlayerAppearance(1610,false); assert.equal(c.walkFrame,0); assert.equal(c.walkFrameTime,0);
});

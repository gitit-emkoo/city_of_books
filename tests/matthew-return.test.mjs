import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createMatthewStory, advanceMatthewStory } from '../drafts/matthewStory.mjs';
import { MATTHEW_SAVE_KEY, loadMatthewStory, saveMatthewStory } from '../drafts/matthewSave.mjs';
import { matthewPossessions } from '../drafts/matthewFlower.mjs';
import { wantsGeulBattle, canResolveGeul, caveBookVisible, resetGeulAfterDefeat } from '../drafts/matthewCombat.mjs';
const advance = (s,a) => advanceMatthewStory(s,a).state;
const actions = ['MEET_MATTHEW','WATER_POT','TALK_AFTER_WATERING','MEET_GEUL','DEFEAT_GEUL','MEET_BOOK','RETURN_TO_VILLAGE','MATTHEW_REUNION'];
function mem(){const data=new Map(); return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))};}
const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');
function extract(name) { const start=main.indexOf(`function ${name}(`); assert.ok(start>=0); let i=main.indexOf('{',start), depth=1, j=i+1; while(depth && j<main.length) {if(main[j]==='{')depth++;if(main[j]==='}')depth--;j++;} return main.slice(start,j); }
function bossContext(kind='geul',hp=20){const c={bossActive:true,bossMesh:{userData:{kind,hp,maxHp:20,phase:1},position:{x:2,z:3}},matthewGeulPending:false,currentMap:'cave',canResolveGeul,questState:{bossDefeated:false},scene:{remove(){}},removeEmojiForMesh(){},matthewGeulVictory(){c.wins++},wins:0,playerGold:0,updateGoldUI(){},createGoldDrop(){},uiHint:{},checkQuestProgress(){},createBoss(){c.spawns++},spawns:0}; vm.createContext(c);vm.runInContext(extract('defeatBoss'),c);return c;}
test('real boss defeat function requires active Geul with finite zero HP and is idempotent',()=>{for(const hp of [20,1,NaN,Infinity]){const c=bossContext('geul',hp);c.defeatBoss();assert.equal(c.wins,0);assert.equal(c.bossActive,true)}const c=bossContext('geul',0);c.defeatBoss();c.defeatBoss();assert.equal(c.wins,1);assert.equal(c.questState.bossDefeated,false);assert.equal(c.playerGold,0)});
test('ink boss victory retains its reward and cannot count as Geul victory',()=>{const c=bossContext('ink',0);c.defeatBoss();assert.equal(c.wins,0);assert.equal(c.questState.bossDefeated,true);assert.equal(c.playerGold,50)});
test('Geul is available only after flower and encounter, loss resets only Geul',()=>{let s=createMatthewStory();assert.equal(wantsGeulBattle(s),false);for(const a of actions.slice(0,4))s=advance(s,a);assert.equal(wantsGeulBattle(s),true);assert.equal(matthewPossessions(s).length,1);const boss={kind:'geul',hp:2,maxHp:20,phase:2};assert.equal(canResolveGeul(true,boss),false);assert.equal(resetGeulAfterDefeat(true,boss),true);assert.equal(boss.hp,20);assert.equal(boss.phase,1);assert.equal(wantsGeulBattle(s),true);assert.equal(resetGeulAfterDefeat(true,{kind:'ink',hp:1,maxHp:20}),false)});
test('v1 save restoration at each step, repeated actions and return are safe',()=>{const st=mem(),storage=()=>st;let s=createMatthewStory();for(const a of actions){s=advance(s,a);assert.equal(saveMatthewStory(storage,s),true);const restored=loadMatthewStory(storage);assert.deepEqual(restored,s);assert.deepEqual(advance(restored,a),restored);s=restored}assert.equal(s.stage,'complete');assert.equal(caveBookVisible(s),false);assert.equal(wantsGeulBattle(s),false);assert.equal(matthewPossessions(s).length,1)});
test('book cannot choose return without victory or without flower',()=>{let s=createMatthewStory();for(const a of actions.slice(0,4))s=advance(s,a);assert.equal(advance(s,'MEET_BOOK').stage,'faceGeul');assert.equal(advance({...s,stage:'meetBook',geulDefeated:true,hasDriedFlower:false},'MEET_BOOK').bookChoseReturn,false);s=advance(s,'DEFEAT_GEUL');assert.equal(s.stage,'meetBook');s=advance(s,'MEET_BOOK');assert.equal(s.bookChoseReturn,true);assert.equal(caveBookVisible(s),false)});
test('invalid or newer v1 progress is never overwritten by an older session',()=>{const st=mem(),storage=()=>st;let s=createMatthewStory();for(const a of actions.slice(0,6))s=advance(s,a);assert.equal(saveMatthewStory(storage,s),true);const before=st.getItem(MATTHEW_SAVE_KEY);assert.equal(saveMatthewStory(storage,createMatthewStory()),false);assert.equal(st.getItem(MATTHEW_SAVE_KEY),before);st.setItem(MATTHEW_SAVE_KEY,'{bad');assert.equal(saveMatthewStory(storage,s),false);assert.equal(st.getItem(MATTHEW_SAVE_KEY),'{bad')});
test('runtime connects encounter and respawn to story and does not spawn the ink boss over Geul',()=>{assert.match(main,/if\(matthewShouldCreateGeul\(\)\)/);assert.match(main,/matthewGeulVictory=\(\)=>\{if\(story\.stage==='faceGeul'\)say\(step\('DEFEAT_GEUL'\)/);assert.match(main,/kind === 'ink' && matthewShouldCreateGeul\(\)/);assert.ok((main.match(/resetGeulAfterDefeat\(bossActive/g)||[]).length>=2);assert.match(main,/if\(matthewBookIsPresent\(\)\)adventureObject/)});
test('story interaction yields to a closer existing NPC as the prompt does',()=>{
  const marker='adventureInteract=function()';
  const start=main.indexOf(marker), end=main.indexOf('const key=adventureNear.userData.adventureKey;',start);
  assert.ok(start>=0 && end>start);
  const handler=main.slice(start,end);
  assert.match(handler,/nearNpcKey&&npcMeshes\[nearNpcKey\]&&player\.position\.distanceTo\(npcMeshes\[nearNpcKey\]\.position\)<player\.position\.distanceTo\(adventureNear\.position\)\)return false/);
  const frame=main.slice(main.indexOf('function adventureFrame()'),main.indexOf('adventureInteract=function()'));
  assert.match(frame,/player\.position\.distanceTo\(npcMeshes\[nearNpcKey\]\.position\)>=player\.position\.distanceTo\(adventureNear\.position\)/);
});
test('actual story handler lets the nearer NPC consume the input',()=>{
 const marker='adventureInteract=function()', start=main.indexOf(marker), body=start+'adventureInteract='.length;
 let i=main.indexOf('{',body), depth=1, end=++i;
 while(depth && end<main.length){if(main[end]==='{')depth++;else if(main[end]==='}')depth--;end++;}
 const source=main.slice(body,end);
 function run(npcDistance,adventureDistance,npcExists=true){
  const target={userData:{adventureKey:'matthew',adventureName:'매튜'},position:{distance:adventureDistance}};
  let called=0;
  const c={adventureTalking:false,adventureNear:target,isDialogueActive:false,duelActive:false,isBookshelfOpen:false,isShopOpen:false,pendingQuest:false,nearNpcKey:npcExists?'writer':null,npcMeshes:{writer:{position:{distance:npcDistance}}},player:{position:{distanceTo:p=>p.distance}},story:{stage:'meet'},step:()=>{called++;return ['hello']},say(){},matthewGeulPending:false,bossActive:false,currentMap:'village'};
  vm.createContext(c); const result=vm.runInContext('('+source+')()',c);return {result,called};
 }
 assert.deepEqual(run(1,1.5),{result:false,called:0});
 assert.deepEqual(run(1.6,1.2),{result:true,called:1});
 assert.deepEqual(run(1,1),{result:true,called:1});
 assert.deepEqual(run(1,1.2,false),{result:true,called:1});
});

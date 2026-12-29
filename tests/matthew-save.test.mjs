import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatthewStory, advanceMatthewStory } from '../drafts/matthewStory.mjs';
import { MATTHEW_SAVE_KEY, loadMatthewStory, saveMatthewStory } from '../drafts/matthewSave.mjs';

function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}
const advance = (story, action) => advanceMatthewStory(story, action).state;

test('meeting then watering survives a new load, without growth or time limits', () => {
  const store = memory(), storage = () => store;
  let story = loadMatthewStory(storage);
  assert.equal(story.stage, 'meet');
  assert.deepEqual(advance(story, 'WATER_POT'), story);
  story = advance(story, 'MEET_MATTHEW');
  assert.equal(story.stage, 'water');
  assert.equal(story.potWatered, false);
  assert.equal(saveMatthewStory(storage, story), true);
  story = loadMatthewStory(storage);
  assert.equal(story.stage, 'water');
  story = advance(story, 'WATER_POT');
  assert.equal(story.stage, 'talkAfterWatering');
  assert.equal(story.potWatered, true);
  assert.equal(saveMatthewStory(storage, story), true);
  assert.deepEqual(loadMatthewStory(storage), story);
  assert.deepEqual(advance(story, 'WATER_POT'), story);
  story = advance(loadMatthewStory(storage), 'TALK_AFTER_WATERING');
  assert.equal(story.stage, 'findGeul');
  assert.equal(story.hasDriedFlower, true);
  assert.equal(saveMatthewStory(storage, story), true);
  assert.deepEqual(loadMatthewStory(storage), story);
});

test('valid later quest states round-trip without fabricating progress', () => {
  const store = memory(), storage = () => store;
  let story = createMatthewStory();
  for (const action of ['MEET_MATTHEW','WATER_POT','TALK_AFTER_WATERING','MEET_GEUL','DEFEAT_GEUL','MEET_BOOK','RETURN_TO_VILLAGE','MATTHEW_REUNION']) {
    story = advance(story, action);
    assert.equal(saveMatthewStory(storage, story), true);
    assert.deepEqual(loadMatthewStory(storage), story);
  }
});

test('invalid, incompatible, and unavailable storage safely fall back', () => {
  const store = memory(), storage = () => store;
  for (const bad of ['{', JSON.stringify({version:99,stage:'water'}), JSON.stringify({version:1,stage:'complete',potWatered:false})]) {
    store.setItem(MATTHEW_SAVE_KEY, bad);
    assert.deepEqual(loadMatthewStory(storage), createMatthewStory());
  }
  const denied = () => { throw new Error('storage denied'); };
  assert.deepEqual(loadMatthewStory(denied), createMatthewStory());
  assert.equal(saveMatthewStory(denied, createMatthewStory()), false);
});

test('a stale session cannot overwrite further progress or invalid future data', () => {
  const store = memory(), storage = () => store;
  const early = advance(createMatthewStory(), 'MEET_MATTHEW');
  const watered = advance(early, 'WATER_POT');
  assert.equal(saveMatthewStory(storage, watered), true);
  assert.equal(saveMatthewStory(storage, early), false);
  assert.deepEqual(loadMatthewStory(storage), watered);
  for (const raw of ['{', JSON.stringify({ version: 2, stage: 'water' })]) {
    store.setItem(MATTHEW_SAVE_KEY, raw);
    assert.equal(saveMatthewStory(storage, early), false);
    assert.equal(store.getItem(MATTHEW_SAVE_KEY), raw);
  }
});

test('quest interaction yields to a closer ordinary NPC and prompt uses same comparison', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.match(source, /distanceTo\(npcMeshes\[nearNpcKey\]\.position\)<player\.position\.distanceTo\(adventureNear\.position\)\)return false/);
  assert.match(source, /distanceTo\(npcMeshes\[nearNpcKey\]\.position\)>=player\.position\.distanceTo\(adventureNear\.position\)/);
});

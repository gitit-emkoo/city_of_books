import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMatthewStory, advanceMatthewStory } from '../drafts/matthewStory.mjs';
import { MATTHEW_SAVE_KEY, loadMatthewStory, saveMatthewStory } from '../drafts/matthewSave.mjs';
import { matthewPossessions, advanceAndSaveMatthew } from '../drafts/matthewFlower.mjs';

function memory() {
  const data = new Map();
  return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, value) };
}
function step(story, action, storage) {
  return advanceAndSaveMatthew(story, action, advanceMatthewStory, saveMatthewStory, storage);
}
function watered() {
  let story = createMatthewStory();
  for (const action of ['MEET_MATTHEW', 'WATER_POT']) story = advanceMatthewStory(story, action).state;
  return story;
}

test('flower is granted once after watering, displayed as a quest possession, and survives reload', () => {
  const store = memory(), storage = () => store;
  let story = createMatthewStory();
  assert.deepEqual(matthewPossessions(story), []);
  let early = step(story, 'TALK_AFTER_WATERING', storage);
  assert.equal(early.state.stage, 'meet');
  assert.deepEqual(matthewPossessions(early.state), []);
  story = step(story, 'MEET_MATTHEW', storage).state;
  assert.deepEqual(matthewPossessions(story), []);
  story = step(story, 'WATER_POT', storage).state;
  assert.deepEqual(matthewPossessions(loadMatthewStory(storage)), []);
  const received = step(loadMatthewStory(storage), 'TALK_AFTER_WATERING', storage);
  assert.equal(received.state.stage, 'findGeul');
  assert.equal(received.state.geulDefeated, false);
  assert.equal(received.state.bookChoseReturn, false);
  assert.equal(received.state.bookReturned, false);
  assert.ok(received.dialogue.some(line => line.includes('꽃')));
  assert.deepEqual(matthewPossessions(received.state).map(item => item.name), ['매튜의 말린 꽃']);
  const restored = loadMatthewStory(storage);
  assert.deepEqual(restored, received.state);
  assert.deepEqual(matthewPossessions(restored), matthewPossessions(received.state));
  const repeat = step(restored, 'TALK_AFTER_WATERING', storage);
  assert.deepEqual(repeat.state, restored);
  assert.deepEqual(repeat.dialogue, []);
  assert.equal(matthewPossessions(repeat.state).length, 1);
});

test('existing v1 flower state restores possession without migration or extra writes', () => {
  const store = memory(), storage = () => store;
  const old = advanceMatthewStory(watered(), 'TALK_AFTER_WATERING').state;
  const raw = JSON.stringify({ ...old, version: 1 });
  store.setItem(MATTHEW_SAVE_KEY, raw);
  assert.deepEqual(matthewPossessions(loadMatthewStory(storage)).map(x => x.name), ['매튜의 말린 꽃']);
  assert.equal(store.getItem(MATTHEW_SAVE_KEY), raw);
});

test('failure warns in dialogue and never overwrites invalid, other-version, or newer saves', () => {
  const previous = watered();
  const later = advanceMatthewStory(advanceMatthewStory(previous, 'TALK_AFTER_WATERING').state, 'MEET_GEUL').state;
  for (const raw of ['{', JSON.stringify({ version: 0 }), JSON.stringify({ version: 2 }), JSON.stringify({ ...later, version: 1 })]) {
    const store = memory(), storage = () => store;
    store.setItem(MATTHEW_SAVE_KEY, raw);
    const result = step(previous, 'TALK_AFTER_WATERING', storage);
    assert.equal(result.state.hasDriedFlower, true);
    assert.match(result.dialogue.at(-1), /저장에 실패/);
    assert.equal(store.getItem(MATTHEW_SAVE_KEY), raw);
  }
  const denied = step(previous, 'TALK_AFTER_WATERING', () => { throw Error('denied'); });
  assert.match(denied.dialogue.at(-1), /저장에 실패/);
  assert.equal(denied.state.hasDriedFlower, true);
  const noop = step(previous, 'MEET_MATTHEW', () => { throw Error('not accessed'); });
  assert.deepEqual(noop.dialogue, []);
});

test('game wires flower possession to inventory separately from ordinary sellable slots', () => {
  const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.match(source, /matthewQuestPossessions=matthewPossessions\(story\);updateInventoryUI\(\)/);
  assert.match(source, /for \(const item of matthewQuestPossessions\)/);
  assert.match(source, /if \(inventory\.length === 0 && matthewQuestPossessions\.length === 0\)/);
  assert.match(source, /advanceAndSaveMatthew\(story,action,advanceMatthewStory,saveMatthewStory/);
});

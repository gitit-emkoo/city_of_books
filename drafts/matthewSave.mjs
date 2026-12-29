import { createMatthewStory } from './matthewStory.mjs';

// This isolated key stores only Matthew's quest, not other game progress.
export const MATTHEW_SAVE_KEY = 'city-of-books.matthew-story.v1';
const stages = ['meet', 'water', 'talkAfterWatering', 'findGeul', 'faceGeul', 'meetBook', 'returnToVillage', 'reunion', 'complete'];

function parseStory(raw) {
  const saved = JSON.parse(raw);
  const index = stages.indexOf(saved?.stage);
  if (saved?.version !== 1 || index < 0 ||
      saved.potWatered !== (index >= 2) ||
      saved.hasDriedFlower !== (index >= 3) ||
      saved.geulDefeated !== (index >= 5) ||
      saved.bookChoseReturn !== (index >= 6) ||
      saved.bookReturned !== (index >= 7)) return null;
  return { stage: saved.stage, potWatered: saved.potWatered, hasDriedFlower: saved.hasDriedFlower, geulDefeated: saved.geulDefeated, bookChoseReturn: saved.bookChoseReturn, bookReturned: saved.bookReturned };
}

export function loadMatthewStory(storage) {
  try {
    const raw = storage().getItem(MATTHEW_SAVE_KEY);
    return raw === null ? createMatthewStory() : parseStory(raw) || createMatthewStory();
  } catch { return createMatthewStory(); }
}

export function saveMatthewStory(storage, story) {
  try {
    const store = storage();
    const old = store.getItem(MATTHEW_SAVE_KEY);
    if (old !== null) {
      const previous = parseStory(old);
      // Never overwrite unreadable, future-version, or further-progressed saves.
      if (!previous || stages.indexOf(previous.stage) > stages.indexOf(story.stage)) return false;
    }
    const next = JSON.stringify({ ...story, version: 1 });
    if (!parseStory(next)) return false;
    store.setItem(MATTHEW_SAVE_KEY, next);
    return true;
  } catch { return false; }
}

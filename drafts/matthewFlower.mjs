// The quest owns this item, so it cannot fill ordinary slots or be sold.
export function matthewPossessions(story) {
  return story.hasDriedFlower ? [{ id: 'matthew-dried-flower', icon: '🌼', name: '매튜의 말린 꽃' }] : [];
}

// Keep the completed story in memory when storage fails, but say so in dialogue.
// The save function refuses invalid, unknown-version and further-progressed data.
export function advanceAndSaveMatthew(story, action, advance, save, storage) {
  const result = advance(story, action);
  if (result.dialogue.length && !save(storage, result.state)) {
    return { ...result, dialogue: [...result.dialogue, '⚠ 매튜 이야기 저장에 실패했습니다. 새로고침하면 이번 진행이 사라질 수 있습니다.'] };
  }
  return result;
}

// Decisions shared by the real encounter and its regression tests.
export const wantsGeulBattle = story => story.stage === 'faceGeul' && story.hasDriedFlower && !story.geulDefeated;
export const canResolveGeul = (active, boss) => !!active && boss?.kind === 'geul' && Number.isFinite(boss.hp) && boss.hp <= 0;
export const caveBookVisible = story => !story.bookChoseReturn;
export function resetGeulAfterDefeat(active, boss) {
  if (!active || boss?.kind !== 'geul' || !Number.isFinite(boss.maxHp) || boss.maxHp <= 0) return false;
  boss.hp = boss.maxHp;
  boss.phase = 1;
  return true;
}

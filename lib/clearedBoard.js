// The one-pick rule: a player can't pick the same contestant twice until
// they've "cleared the board" by picking everyone still in the game. Then the
// board starts over — anyone they pick after the clear is used again until
// the next clear. Shared by the pick screen, pick saving, auto-picks and the
// Season Grid so they all agree on who's used.
//
// playerPicks: one player's picks ({ week, contestant_id }), any order.
// activeIds:   Set of ids of the contestants still in the game.
// beforeWeek:  only weeks before this count (the current week's pick never
//              clears the board or uses anyone up for itself).
export function boardSinceLastClear(playerPicks, activeIds, beforeWeek = Infinity) {
  const sorted = [...playerPicks].sort((a, b) => a.week - b.week);
  let usedIds = new Set();
  let clearedThroughWeek = null;
  for (const pick of sorted) {
    if (pick.week >= beforeWeek || !activeIds.has(pick.contestant_id)) continue;
    usedIds.add(pick.contestant_id);
    if (usedIds.size === activeIds.size) {
      clearedThroughWeek = pick.week;
      usedIds = new Set();
    }
  }
  return { usedIds, clearedThroughWeek };
}

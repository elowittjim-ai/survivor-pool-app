import { boardSinceLastClear } from "./clearedBoard";

// Everything the pick screen needs for one player. Shared by the real pick
// screen and the admin's "View as player" page, so the admin sees exactly
// what that player sees.
export async function loadPickScreen(supabase, playerId) {
  const { data: seasonState } = await supabase
    .from("season_state")
    .select("current_week, is_complete, picks_locked")
    .eq("id", 1)
    .single();
  const currentWeek = seasonState?.current_week ?? 1;

  // Its own query so a not-yet-migrated is_finale column can't break the one above.
  const { data: finaleState } = await supabase
    .from("season_state")
    .select("is_finale")
    .eq("id", 1)
    .maybeSingle();

  const { data: contestants } = await supabase
    .from("contestants")
    .select("id, name, tribe, photo_url")
    .eq("status", "active")
    .order("name");

  const { data: playerPicks } = await supabase
    .from("picks")
    .select("week, contestant_id, contestants(name, status, eliminated_week)")
    .eq("player_id", playerId)
    .order("week");

  const picks = playerPicks || [];

  let outStatus = null;
  for (const pick of picks) {
    if (pick.week >= currentWeek) continue;
    const c = pick.contestants;
    if (c && c.status === "eliminated" && c.eliminated_week === pick.week) {
      outStatus = { outWeek: pick.week, outContestant: c.name };
      break;
    }
  }

  const active = contestants || [];
  const { usedIds, clearedThroughWeek } = boardSinceLastClear(
    picks,
    new Set(active.map((c) => c.id)),
    currentWeek
  );

  const currentPick = picks.find((p) => p.week === currentWeek) || null;

  return {
    currentWeek,
    isComplete: !!seasonState?.is_complete,
    outStatus,
    pickViewProps: {
      week: currentWeek,
      contestants: active,
      usedIds: [...usedIds],
      clearedThroughWeek,
      currentPickId: currentPick?.contestant_id || null,
      currentPickName: currentPick?.contestants?.name || null,
      picksLocked: !!seasonState?.picks_locked,
      isFinale: !!finaleState?.is_finale,
    },
  };
}

// Shared by the Season Grid and (once the season's complete) the Results
// screen — same player-rows/contestant-columns layout as the legacy
// spreadsheet in both places, not two copies that can drift apart.

import { tribeColor } from "./tribeColor";

// lastClosedWeek limits which weeks can clear a player's board, matching the
// pick screen (which only counts weeks before the current one). Leave it out
// once the season's over and every week counts.
export function buildGridData(players, allContestants, picks, lastClosedWeek = Infinity) {
  const activeContestants = (allContestants || [])
    .filter((c) => c.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const eliminatedContestants = (allContestants || [])
    .filter((c) => c.status === "eliminated")
    .sort((a, b) => (a.eliminated_week ?? 0) - (b.eliminated_week ?? 0) || a.name.localeCompare(b.name));
  const contestantColumns = [...activeContestants, ...eliminatedContestants];

  // The header count is scoped to a single week per contestant, not a
  // running season total — for someone still in it, how many picked them
  // *this week*; for someone already out, how many picked them *the week
  // they were voted out* (picks for them after that don't happen, so
  // "latest week" would otherwise read as a wrong, stale 0).
  const weekToCount = (picks || []).reduce((max, p) => Math.max(max, p.week), 0);
  const targetWeekByContestant = new Map();
  for (const c of activeContestants) targetWeekByContestant.set(c.id, weekToCount);
  for (const c of eliminatedContestants) targetWeekByContestant.set(c.id, c.eliminated_week);

  const weekByPlayerContestant = new Map();
  const pickCountByContestant = new Map();
  const picksByPlayer = new Map();
  // Sorted so a contestant picked more than once shows their latest week.
  const sortedPicks = [...(picks || [])].sort((a, b) => a.week - b.week);
  for (const pick of sortedPicks) {
    weekByPlayerContestant.set(`${pick.player_id}:${pick.contestant_id}`, pick.week);
    if (pick.week === targetWeekByContestant.get(pick.contestant_id)) {
      pickCountByContestant.set(pick.contestant_id, (pickCountByContestant.get(pick.contestant_id) || 0) + 1);
    }
    if (!picksByPlayer.has(pick.player_id)) picksByPlayer.set(pick.player_id, []);
    picksByPlayer.get(pick.player_id).push(pick);
  }

  // Once a player has picked every contestant still in the game, their board
  // is cleared and they can pick anyone again — so blank the active columns
  // back out, keeping only picks made after the clear. Eliminated columns
  // keep their full history.
  const activeIds = new Set(activeContestants.map((c) => c.id));
  for (const [playerId, playerPicks] of picksByPlayer) {
    let usedSinceClear = new Set();
    let clearedThroughWeek = null;
    for (const pick of playerPicks) {
      if (pick.week > lastClosedWeek || !activeIds.has(pick.contestant_id)) continue;
      usedSinceClear.add(pick.contestant_id);
      if (usedSinceClear.size === activeIds.size) {
        clearedThroughWeek = pick.week;
        usedSinceClear = new Set();
      }
    }
    if (clearedThroughWeek === null) continue;
    for (const id of activeIds) weekByPlayerContestant.delete(`${playerId}:${id}`);
    for (const pick of playerPicks) {
      if (pick.week > clearedThroughWeek && activeIds.has(pick.contestant_id)) {
        weekByPlayerContestant.set(`${playerId}:${pick.contestant_id}`, pick.week);
      }
    }
  }

  function outWeekFor(playerPicks) {
    for (const pick of playerPicks) {
      const c = pick.contestants;
      if (c && c.status === "eliminated" && c.eliminated_week === pick.week) {
        return pick.week;
      }
    }
    return null;
  }

  const rows = (players || [])
    .map((p) => ({ ...p, outWeek: outWeekFor(picksByPlayer.get(p.id) || []) }))
    .sort((a, b) => a.display_name.localeCompare(b.display_name));

  return {
    contestantColumns,
    weekByPlayerContestant,
    pickCountByContestant,
    targetWeekByContestant,
    aliveRows: rows.filter((p) => p.outWeek === null),
    outRows: rows.filter((p) => p.outWeek !== null),
  };
}

export default function SeasonGridTable({
  contestantColumns,
  weekByPlayerContestant,
  pickCountByContestant,
  targetWeekByContestant,
  aliveRows,
  outRows,
  highlightWeek = null,
  emptyContestantsMessage = "No contestants yet.",
  emptyPlayersMessage = "No approved players yet.",
}) {
  // contestantColumns is ordered active-then-eliminated (see buildGridData),
  // so this is the one index boundary where the two groups meet.
  function columnDivider(i) {
    return contestantColumns[i].status === "eliminated" &&
      contestantColumns[i - 1]?.status !== "eliminated"
      ? { borderLeft: "2px solid var(--sp-border)" }
      : undefined;
  }

  function renderPlayerRow(p) {
    return (
      <tr key={p.id}>
        <td className="sp-sticky-name" style={p.outWeek !== null ? { color: "var(--sp-text-muted)" } : undefined}>
          {p.display_name}
        </td>
        {contestantColumns.map((c, i) => {
          const week = weekByPlayerContestant.get(`${p.id}:${c.id}`);
          if (week === undefined) {
            return <td key={c.id} className="sp-cell-empty" style={columnDivider(i)}>—</td>;
          }
          const isOutHere = p.outWeek === week;
          const className = [
            isOutHere ? "sp-cell-out" : "sp-cell-survived",
            week === highlightWeek ? "sp-cell-current" : "",
          ].join(" ");
          return (
            <td key={c.id} className={className} style={columnDivider(i)}>
              W{week}
            </td>
          );
        })}
      </tr>
    );
  }

  function renderHeader() {
    return (
      <thead>
        <tr>
          <th>Player</th>
          {contestantColumns.map((c, i) => (
            <th
              key={c.id}
              style={{
                ...(c.status === "eliminated"
                  ? { color: "var(--sp-text-muted)", background: "var(--sp-danger-soft)" }
                  : undefined),
                ...columnDivider(i),
              }}
            >
              <div className="sp-avatar" style={{ margin: "0 auto 6px" }}>
                {c.photo_url ? <img src={c.photo_url} alt={c.name} /> : c.name.slice(0, 2).toUpperCase()}
              </div>
              {c.name}
              <div
                className="sp-c-sub"
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: c.status === "eliminated" ? undefined : tribeColor(c.tribe),
                }}
              >
                {c.tribe || "—"}
                {c.status === "eliminated" ? " · out" : ""}
              </div>
              <div className="sp-c-sub" style={{ fontWeight: 400 }}>
                {pickCountByContestant.get(c.id) || 0} picked
                {targetWeekByContestant.get(c.id) ? ` (wk ${targetWeekByContestant.get(c.id)})` : ""}
              </div>
            </th>
          ))}
        </tr>
      </thead>
    );
  }

  function renderGrid(rows, emptyMessage) {
    if (rows.length === 0) {
      return <p className="sp-section-sub">{emptyMessage}</p>;
    }
    return (
      <div className="sp-table-wrap">
        <table className="sp-grid-table">
          {renderHeader()}
          <tbody>{rows.map(renderPlayerRow)}</tbody>
        </table>
      </div>
    );
  }

  if (contestantColumns.length === 0) {
    return <p className="sp-section-sub">{emptyContestantsMessage}</p>;
  }

  if (aliveRows.length === 0 && outRows.length === 0) {
    return <p className="sp-section-sub">{emptyPlayersMessage}</p>;
  }

  return (
    <>
      <div className="sp-c-sub" style={{ fontWeight: 600, color: "var(--sp-text)", marginBottom: 6 }}>
        Still in it ({aliveRows.length})
      </div>
      {renderGrid(aliveRows, "Nobody left — everyone's been eliminated.")}

      <div className="sp-c-sub" style={{ fontWeight: 600, color: "var(--sp-text)", margin: "20px 0 6px" }}>
        Eliminated ({outRows.length})
      </div>
      {renderGrid(outRows, "Nobody eliminated yet.")}
    </>
  );
}

"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  approvePlayer,
  rejectPlayer,
  addContestant,
  closeWeek,
  declareWinner,
  promoteToAdmin,
  revokeAccess,
  updateVenmoHandle,
  bulkApprove,
  startSeason,
  toggleMute,
  answerQuestion,
  deleteQuestion,
  sendReminder,
  fixPick,
  fixContestantStatus,
  updateCommissionerMessage,
  lockPicks,
  updateContestantTribe,
  updateTotalPrizePool,
  setFinaleWeek,
} from "./actions";

const initialState = { error: null, success: false };

function CommissionerMessageCard({ currentMessage }) {
  const [state, formAction, pending] = useActionState(updateCommissionerMessage, initialState);
  return (
    <div className="sp-card">
      <div className="sp-section-title">📣 Message from the Commissioner</div>
      <p className="sp-section-sub">
        Shown on everyone&apos;s Home screen. Leave it blank to hide the section entirely.
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {state?.success && (
        <div className="sp-banner" style={{ margin: "0 0 10px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          Saved.
        </div>
      )}
      <form action={formAction} className="sp-form">
        <textarea
          className="sp-input"
          name="message"
          rows={3}
          defaultValue={currentMessage || ""}
          placeholder="e.g. Reminder: picks lock Sunday 8pm before the episode airs!"
          style={{ resize: "vertical", fontFamily: "inherit" }}
        />
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Saving…" : "Save message"}
        </button>
      </form>
    </div>
  );
}

function SendReminderCard() {
  const [state, formAction, pending] = useActionState(sendReminder, initialState);

  return (
    <div className="sp-card">
      <div className="sp-section-title">📧 Send reminder email</div>
      <p className="sp-section-sub">
        Emails everyone who has an account (approved or still pending) — good for pick
        deadlines, buy-in nudges, or any other announcement.
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {state?.success && (
        <div className="sp-banner" style={{ margin: "0 0 10px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          Sent to {state.sentCount} of {state.totalCount} players.
        </div>
      )}
      <form
        action={formAction}
        className="sp-form"
        onSubmit={(e) => {
          if (!confirm("Send this email to every player with an account? This can't be undone.")) {
            e.preventDefault();
          }
        }}
      >
        <input className="sp-input" name="subject" placeholder="Subject" />
        <textarea
          className="sp-input"
          name="message"
          rows={4}
          placeholder="e.g. Reminder: picks lock Sunday 8pm before the episode airs!"
          style={{ resize: "vertical", fontFamily: "inherit" }}
        />
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Sending…" : "Send to all players"}
        </button>
      </form>
    </div>
  );
}

function ApproveRow({ player }) {
  const [approveState, approveAction, approvePending] = useActionState(approvePlayer, initialState);
  const [rejectState, rejectAction, rejectPending] = useActionState(rejectPlayer, initialState);
  if (approveState.success || rejectState.success) return null;
  return (
    <div className="sp-row">
      <span>
        {player.display_name} <span className="sp-c-sub">({player.email})</span>
      </span>
      <div style={{ display: "flex", gap: 8 }}>
        <form action={rejectAction}>
          <input type="hidden" name="profileId" value={player.id} />
          <button
            type="submit"
            className="sp-btn sp-btn-secondary"
            disabled={approvePending || rejectPending}
            onClick={(e) => {
              if (!confirm(`Reject ${player.display_name}? This deletes their account.`)) {
                e.preventDefault();
              }
            }}
          >
            {rejectPending ? "Rejecting…" : "Reject"}
          </button>
        </form>
        <form action={approveAction}>
          <input type="hidden" name="profileId" value={player.id} />
          <button type="submit" className="sp-btn sp-btn-secondary" disabled={approvePending || rejectPending}>
            {approvePending ? "Approving…" : "Approve"}
          </button>
        </form>
      </div>
    </div>
  );
}

function QuestionRow({ question }) {
  const [state, formAction, pending] = useActionState(answerQuestion, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteQuestion, initialState);
  const isAnswered = question.answered || state.success;

  if (deleteState.success) return null;

  return (
    <div className="sp-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
        <strong>{question.profiles?.display_name || "Unknown player"}</strong>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="sp-c-sub">{new Date(question.created_at).toLocaleDateString()}</span>
          <form action={deleteAction}>
            <input type="hidden" name="questionId" value={question.id} />
            <button
              type="submit"
              className="sp-btn sp-btn-secondary"
              style={{ padding: "2px 8px", fontSize: "0.8em" }}
              disabled={deletePending}
              onClick={(e) => {
                if (!confirm("Delete this question? This can't be undone.")) {
                  e.preventDefault();
                }
              }}
            >
              {deletePending ? "Deleting…" : "Delete"}
            </button>
          </form>
        </div>
      </div>
      <p className="sp-section-sub" style={{ margin: 0 }}>{question.question}</p>
      {isAnswered ? (
        <p style={{ margin: 0 }}>
          <span className="sp-c-sub">✓ Replied: </span>
          {question.answer}
        </p>
      ) : (
        <form action={formAction} className="sp-form" style={{ width: "100%" }}>
          <input type="hidden" name="questionId" value={question.id} />
          {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: 0 }}>{state.error}</div>}
          <textarea
            className="sp-input"
            name="answer"
            rows={2}
            placeholder="Type your reply…"
            style={{ resize: "vertical", fontFamily: "inherit" }}
          />
          <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
            {pending ? "Sending…" : "Send reply"}
          </button>
        </form>
      )}
    </div>
  );
}

function QuestionsCard({ questions }) {
  const unansweredCount = questions.filter((q) => !q.answered).length;

  if (questions.length === 0) return null;

  return (
    <div className="sp-card">
      <div className="sp-section-title">✉️ Player questions</div>
      <p className="sp-section-sub">
        {unansweredCount === 0 ? "No open questions." : `${unansweredCount} waiting on a reply.`}
      </p>
      {questions.map((q) => (
        <QuestionRow key={q.id} question={q} />
      ))}
    </div>
  );
}

function BulkApproveCard() {
  const [state, formAction, pending] = useActionState(bulkApprove, initialState);
  return (
    <div className="sp-card">
      <div className="sp-section-title">Approve by email</div>
      <p className="sp-section-sub">
        Paste the emails of everyone whose buy-in you&apos;ve confirmed (one per line, or
        comma-separated) — works whether they&apos;ve already signed up or not. Already
        signed up? Approved instantly. Haven&apos;t signed up yet? They&apos;re cleared in
        advance and get approved automatically the moment they do.
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {state?.summary && (
        <div className="sp-banner" style={{ margin: "0 0 10px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          {state.summary}
        </div>
      )}
      <form action={formAction} className="sp-form">
        <textarea
          className="sp-input"
          name="emails"
          rows={3}
          placeholder={"jane@example.com\njohn@example.com"}
          style={{ resize: "vertical", fontFamily: "inherit" }}
        />
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Approving…" : "Bulk-approve"}
        </button>
      </form>
    </div>
  );
}

function PlayerRow({ player, isSelf }) {
  const [promoteState, promoteAction, promotePending] = useActionState(promoteToAdmin, initialState);
  const [revokeState, revokeAction, revokePending] = useActionState(revokeAccess, initialState);
  const [muteState, muteAction, mutePending] = useActionState(toggleMute, initialState);
  const [venmoState, venmoAction, venmoPending] = useActionState(updateVenmoHandle, initialState);
  const [venmoHandle, setVenmoHandle] = useState(player.venmo_handle || "");
  if (revokeState.success) return null;

  const muted = player.chat_muted;

  return (
    <div className="sp-row" style={{ flexWrap: "wrap" }}>
      <span>
        {player.display_name}
        {player.is_admin && (
          <span className="sp-pill" style={{ marginLeft: 8, background: "var(--sp-gold-soft)", color: "var(--sp-gold)" }}>
            Admin
          </span>
        )}
        {muted && (
          <span className="sp-pill" style={{ marginLeft: 8, background: "var(--sp-danger-soft)", color: "#f0a99e" }}>
            Muted
          </span>
        )}
        <br />
        <span className="sp-c-sub">{player.email}</span>
      </span>
      <span style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <form action={venmoAction} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="hidden" name="profileId" value={player.id} />
          <input
            className="sp-input"
            style={{ width: 110, padding: "6px 8px" }}
            type="text"
            name="venmoHandle"
            value={venmoHandle}
            onChange={(e) => setVenmoHandle(e.target.value)}
            placeholder="Venmo @handle"
          />
          <button
            type="submit"
            className="sp-btn sp-btn-secondary"
            disabled={venmoPending || venmoHandle === (player.venmo_handle || "")}
          >
            {venmoPending ? "…" : "Save"}
          </button>
        </form>
        {player.venmo_handle && (
          <a
            href={`https://venmo.com/${player.venmo_handle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="sp-btn sp-btn-secondary"
          >
            💸 Pay
          </a>
        )}
        {!player.is_admin && (
          <form action={promoteAction}>
            <input type="hidden" name="profileId" value={player.id} />
            <button type="submit" className="sp-btn sp-btn-secondary" disabled={promotePending || promoteState.success}>
              {promoteState.success ? "Co-admin" : promotePending ? "…" : "Make co-admin"}
            </button>
          </form>
        )}
        {!isSelf && (
          <form action={muteAction}>
            <input type="hidden" name="profileId" value={player.id} />
            <input type="hidden" name="mute" value={(!muted).toString()} />
            <button type="submit" className="sp-btn sp-btn-secondary" disabled={mutePending}>
              {mutePending ? "…" : muted ? "Unmute" : "Mute in chat"}
            </button>
          </form>
        )}
        {!isSelf && (
          <form action={revokeAction}>
            <input type="hidden" name="profileId" value={player.id} />
            <button type="submit" className="sp-btn sp-btn-secondary" disabled={revokePending}>
              {revokePending ? "…" : "Revoke access"}
            </button>
          </form>
        )}
      </span>
      {(promoteState.error || revokeState.error || muteState.error || venmoState.error) && (
        <div className="sp-banner sp-banner-error" style={{ marginTop: 8, width: "100%" }}>
          {promoteState.error || revokeState.error || muteState.error || venmoState.error}
        </div>
      )}
    </div>
  );
}

function PlayersCard({ approvedPlayers, currentUserId }) {
  return (
    <div className="sp-card">
      <div className="sp-section-title">Players</div>
      <p className="sp-section-sub">
        Everyone with access to this season. Co-admins have the exact same admin powers as
        you — there&apos;s no reduced role.
      </p>
      {approvedPlayers.length === 0 ? (
        <p className="sp-section-sub">Nobody&apos;s been approved yet.</p>
      ) : (
        approvedPlayers.map((p) => (
          <PlayerRow key={p.id} player={p} isSelf={p.id === currentUserId} />
        ))
      )}
    </div>
  );
}

function CurrentPicksCard({ approvedPlayers, currentWeekPicks, currentWeek, outPlayerIds }) {
  const pickByPlayer = new Map(currentWeekPicks.map((p) => [p.player_id, p.contestants?.name]));
  // Players already out of the pool don't pick anymore, so leave them off.
  const outIds = new Set(outPlayerIds);
  const alivePlayers = approvedPlayers.filter((p) => !outIds.has(p.id));
  const pickedCount = alivePlayers.filter((p) => pickByPlayer.has(p.id)).length;

  return (
    <div className="sp-card">
      <div className="sp-section-title">Week {currentWeek} picks so far</div>
      <p className="sp-section-sub">
        {pickedCount} of {alivePlayers.length} players still in it have picked.
        {outIds.size > 0 && ` (${approvedPlayers.length - alivePlayers.length} already out not shown.)`}
        {" "}Tap a name to see their pick screen as they see it.
      </p>
      {alivePlayers.length === 0 ? (
        <p className="sp-section-sub">No players still in it.</p>
      ) : (
        alivePlayers.map((p) => {
          const pick = pickByPlayer.get(p.id);
          return (
            <div key={p.id} className="sp-row">
              <Link href={`/admin/view-as?player=${p.id}`} style={{ color: "inherit" }}>
                👁️ {p.display_name}
              </Link>
              {pick ? (
                <span>{pick}</span>
              ) : (
                <span
                  className="sp-pill"
                  style={{ background: "var(--sp-surface-2)", color: "var(--sp-text-muted)" }}
                >
                  Not picked yet
                </span>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function StartSeasonCard({ seasonStarted, currentWeek }) {
  const [state, formAction, pending] = useActionState(startSeason, initialState);
  if (seasonStarted) return null;

  return (
    <div className="sp-card" style={{ border: "2px solid var(--sp-gold)" }}>
      <div className="sp-section-title">🚦 Season hasn&apos;t started yet</div>
      <p className="sp-section-sub">
        Players can already sign up, get approved, and preview the Home, Pick, and Season
        Grid screens. The only thing this gates is the Sunday auto-lock — it won&apos;t
        run until you start the season. Do this once the premiere is about to air and
        you&apos;re ready for week {currentWeek} to really be underway.
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      <form action={formAction}>
        <button type="submit" className="sp-btn sp-btn-primary" disabled={pending}>
          {pending ? "Starting…" : "▶️ Start the season"}
        </button>
      </form>
    </div>
  );
}

function FinaleWeekCard({ currentWeek, isFinale, isComplete, columnExists }) {
  const [state, formAction, pending] = useActionState(setFinaleWeek, initialState);
  if (isComplete) return null;

  return (
    <div className="sp-card" style={isFinale ? { border: "2px solid var(--sp-gold)" } : undefined}>
      <div className="sp-section-title">🏆 Final week</div>
      <p className="sp-section-sub">
        {isFinale
          ? `On — week ${currentWeek} is the finale. Players are picking who will WIN, not who survives. Lock picks as usual, then after the finale airs, declare the winner at the bottom of this tab. Don't record eliminations this week.`
          : "Turn this on before picks open for the finale episode. The pick screen will ask players who will win Survivor, and only that pick counts toward the pot."}
      </p>
      {!columnExists && (
        <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>
          Run migration 0025_finale_week.sql in Supabase before using this.
        </div>
      )}
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      <form action={formAction}>
        <input type="hidden" name="finale" value={isFinale ? "off" : "on"} />
        <button
          type="submit"
          className={"sp-btn sp-btn-block " + (isFinale ? "sp-btn-secondary" : "sp-btn-primary")}
          disabled={pending || !columnExists}
        >
          {pending ? "Saving…" : isFinale ? "Turn off Final week" : `🏆 Make week ${currentWeek} the final week`}
        </button>
      </form>
    </div>
  );
}

function LockPicksCard({ currentWeek, picksLocked }) {
  const [state, formAction, pending] = useActionState(lockPicks, initialState);
  const [skipAutoPick, setSkipAutoPick] = useState(false);

  return (
    <div className="sp-card">
      <div className="sp-section-title">Step 1: Lock week {currentWeek} picks</div>
      <p className="sp-section-sub">
        {picksLocked
          ? "Locked — nobody can submit or change a pick until you record this week's result and move to the next week."
          : "Players can still change their pick. Lock it once the deadline passes (e.g. Monday morning) so nobody can sneak in a late change — anyone who hasn't picked yet gets the alphabetical auto-pick at the same time."}
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {picksLocked ? (
        <div className="sp-banner" style={{ margin: 0, background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          🔒 Picks are locked
        </div>
      ) : (
        <form action={formAction}>
          <label className="sp-row" style={{ cursor: "pointer", border: "none", padding: "0 0 10px" }}>
            <span className="sp-c-sub">No picks this week (e.g. week 1) — skip auto-pick</span>
            <input
              type="checkbox"
              name="skipAutoPick"
              value="true"
              checked={skipAutoPick}
              onChange={(e) => setSkipAutoPick(e.target.checked)}
            />
          </label>
          <button type="submit" className="sp-btn sp-btn-primary sp-btn-block" disabled={pending}>
            {pending ? "Locking…" : `🔒 Lock week ${currentWeek} picks`}
          </button>
        </form>
      )}
    </div>
  );
}

function CloseWeekCard({ currentWeek, activeContestants }) {
  const [staged, setStaged] = useState(new Set());
  const [skipAutoPick, setSkipAutoPick] = useState(false);
  const [state, formAction, pending] = useActionState(closeWeek, initialState);

  function toggle(id) {
    setStaged((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="sp-card">
      <div className="sp-section-title">Step 2: Record week {currentWeek} result</div>
      <p className="sp-section-sub">
        After the episode airs — check anyone voted out, then close the week to open up
        next week&apos;s picks. (Anyone who somehow still hasn&apos;t picked gets the
        alphabetical auto-pick here too, as a backup.)
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {activeContestants.length === 0 && (
        <p className="sp-section-sub">No active contestants yet — add some in the Roster card below.</p>
      )}
      {activeContestants.map((c) => (
        <label key={c.id} className="sp-row" style={{ cursor: "pointer" }}>
          <span>
            {c.name} <span className="sp-c-sub">· {c.tribe || "—"}</span>
          </span>
          <input type="checkbox" checked={staged.has(c.id)} onChange={() => toggle(c.id)} />
        </label>
      ))}
      <label className="sp-row" style={{ cursor: "pointer", border: "none", padding: "9px 0 0" }}>
        <span className="sp-c-sub">No picks this week (e.g. week 1) — skip auto-pick</span>
        <input
          type="checkbox"
          checked={skipAutoPick}
          onChange={(e) => setSkipAutoPick(e.target.checked)}
        />
      </label>
      <form action={formAction} style={{ marginTop: 14 }}>
        {[...staged].map((id) => (
          <input key={id} type="hidden" name="eliminate" value={id} />
        ))}
        {skipAutoPick && <input type="hidden" name="skipAutoPick" value="true" />}
        <button
          type="submit"
          className="sp-btn sp-btn-danger sp-btn-block"
          disabled={pending || activeContestants.length === 0}
        >
          {pending
            ? "Saving…"
            : staged.size === 0
              ? `Close week ${currentWeek}, no elimination`
              : `Save result & advance to week ${currentWeek + 1}`}
        </button>
      </form>
    </div>
  );
}

function RosterCard() {
  const [state, formAction, pending] = useActionState(addContestant, initialState);
  return (
    <div className="sp-card">
      <div className="sp-section-title">Roster</div>
      <p className="sp-section-sub">Add a contestant to this season&apos;s cast.</p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      <form action={formAction} className="sp-form" style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <input className="sp-input" style={{ flex: 2, minWidth: 140 }} name="name" placeholder="Contestant name" required />
        <input className="sp-input" style={{ flex: 1, minWidth: 100 }} name="tribe" placeholder="Tribe" />
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Adding…" : "+ Add contestant"}
        </button>
      </form>
    </div>
  );
}

function FixPickCard({ approvedPlayers, allContestants, currentWeek, currentWeekPicks }) {
  const [state, formAction, pending] = useActionState(fixPick, initialState);
  const [playerId, setPlayerId] = useState("");
  const [week, setWeek] = useState(currentWeek);
  const currentPick =
    playerId && Number(week) === currentWeek
      ? currentWeekPicks.find((p) => p.player_id === playerId)?.contestants?.name || null
      : null;
  return (
    <div className="sp-card">
      <div className="sp-section-title">Change a player&apos;s pick</div>
      <p className="sp-section-sub">
        Change what a player is on record as having picked for a given week — past or
        current. Overwrites whatever&apos;s there now.
      </p>
      {playerId && Number(week) === currentWeek && (
        <p className="sp-section-sub">
          Current week {currentWeek} pick: <strong>{currentPick || "none yet"}</strong>
        </p>
      )}
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {state?.success && (
        <div className="sp-banner" style={{ margin: "0 0 10px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          Saved.
        </div>
      )}
      <form action={formAction} className="sp-form" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
        <div style={{ flex: 2, minWidth: 140 }}>
          <label className="sp-label" htmlFor="fix-pick-player">Player</label>
          <select
            id="fix-pick-player"
            name="playerId"
            className="sp-input"
            required
            value={playerId}
            onChange={(e) => setPlayerId(e.target.value)}
          >
            <option value="" disabled>Select a player</option>
            {approvedPlayers.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: 80 }}>
          <label className="sp-label" htmlFor="fix-pick-week">Week</label>
          <input
            id="fix-pick-week"
            className="sp-input"
            name="week"
            type="number"
            min={1}
            max={currentWeek}
            value={week}
            onChange={(e) => setWeek(e.target.value)}
            required
          />
        </div>
        <div style={{ flex: 2, minWidth: 140 }}>
          <label className="sp-label" htmlFor="fix-pick-contestant">Contestant</label>
          <select id="fix-pick-contestant" name="contestantId" className="sp-input" required defaultValue="">
            <option value="" disabled>Select a contestant</option>
            {allContestants.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.status === "eliminated" ? " (out)" : ""}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Saving…" : "Save correction"}
        </button>
      </form>
    </div>
  );
}

function FixContestantRow({ contestant }) {
  const [statusState, statusAction, statusPending] = useActionState(fixContestantStatus, initialState);
  const [tribeState, tribeAction, tribePending] = useActionState(updateContestantTribe, initialState);
  const [week, setWeek] = useState(contestant.eliminated_week || "");
  const [tribe, setTribe] = useState(contestant.tribe || "");

  return (
    <div className="sp-row" style={{ flexWrap: "wrap" }}>
      <span>
        {contestant.name}{" "}
        <span className="sp-c-sub">
          {contestant.status === "eliminated" ? `· out week ${contestant.eliminated_week}` : "· active"}
        </span>
      </span>
      <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <form action={tribeAction} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="hidden" name="contestantId" value={contestant.id} />
          <input
            className="sp-input"
            style={{ width: 90, padding: "6px 8px" }}
            type="text"
            name="tribe"
            value={tribe}
            onChange={(e) => setTribe(e.target.value)}
            placeholder="Tribe"
          />
          <button
            type="submit"
            className="sp-btn sp-btn-secondary"
            disabled={tribePending || tribe === (contestant.tribe || "")}
          >
            {tribePending ? "…" : "Save tribe"}
          </button>
        </form>
        <form action={statusAction} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="hidden" name="contestantId" value={contestant.id} />
          <input type="hidden" name="statusAction" value="eliminate" />
          <input
            className="sp-input"
            style={{ width: 64, padding: "6px 8px" }}
            type="number"
            name="week"
            min={1}
            value={week}
            onChange={(e) => setWeek(e.target.value)}
            placeholder="wk"
          />
          <button type="submit" className="sp-btn sp-btn-secondary" disabled={statusPending || !week}>
            {statusPending ? "…" : "Set eliminated"}
          </button>
        </form>
        {contestant.status === "eliminated" && (
          <form action={statusAction}>
            <input type="hidden" name="contestantId" value={contestant.id} />
            <input type="hidden" name="statusAction" value="revert" />
            <button type="submit" className="sp-btn sp-btn-secondary" disabled={statusPending}>
              {statusPending ? "…" : "Revert to active"}
            </button>
          </form>
        )}
      </span>
      {(statusState?.error || tribeState?.error) && (
        <div className="sp-banner sp-banner-error" style={{ marginTop: 8, width: "100%" }}>
          {statusState?.error || tribeState?.error}
        </div>
      )}
    </div>
  );
}

function CorrectionsCard({ allContestants, recentCorrections }) {
  return (
    <div className="sp-card">
      <div className="sp-section-title">Contestant corrections</div>
      <p className="sp-section-sub">
        Fix a tribe or elimination mistake at any point in the season — nothing else needs
        recalculating by hand, every screen reads live from this data.
      </p>
      <div style={{ marginTop: 14 }}>
        <div className="sp-c-sub" style={{ marginBottom: 6 }}>Contestant status</div>
        {allContestants.map((c) => (
          <FixContestantRow key={c.id} contestant={c} />
        ))}
      </div>
      {recentCorrections.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="sp-c-sub" style={{ marginBottom: 6 }}>Recent corrections</div>
          {recentCorrections.map((c) => (
            <p key={c.id} className="sp-notice" style={{ textAlign: "left", margin: "4px 0" }}>
              {c.description}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function PrizePoolCard({ currentAmount, buyInAmount, adminFeeAmount, approvedCount }) {
  const [state, formAction, pending] = useActionState(updateTotalPrizePool, initialState);
  const netPerPlayer = Number(buyInAmount || 0) - Number(adminFeeAmount || 0);
  const autoAmount = netPerPlayer * approvedCount;

  return (
    <div className="sp-card">
      <div className="sp-section-title">💰 Total prize pool</div>
      <p className="sp-section-sub">
        Leave blank to auto-calculate as ${netPerPlayer} × {approvedCount} approved players
        (${autoAmount.toLocaleString()}) — that&apos;s the ${buyInAmount} buy-in minus the ${adminFeeAmount}{" "}
        admin fee. Set an exact amount here if the real total you collected ends up different.
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {state?.success && (
        <div className="sp-banner" style={{ margin: "0 0 10px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          Saved.
        </div>
      )}
      <form action={formAction} className="sp-form" style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <input
          className="sp-input"
          style={{ flex: 1, minWidth: 140 }}
          name="amount"
          type="number"
          min="0"
          step="0.01"
          defaultValue={currentAmount ?? ""}
          placeholder={`e.g. ${autoAmount}`}
        />
        <button type="submit" className="sp-btn sp-btn-secondary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}

function FinaleCard({ activeContestants, isComplete, isFinale }) {
  const [state, formAction, pending] = useActionState(declareWinner, initialState);
  return (
    <div className="sp-card">
      <div className="sp-section-title">🏆 Finale: declare the winner</div>
      <p className="sp-section-sub">
        {isFinale || isComplete
          ? "Whoever's still alive and picked this contestant as their finale pick splits the pot."
          : "Available once Final week is turned on (top of this tab)."}
      </p>
      {state?.error && <div className="sp-banner sp-banner-error" style={{ margin: "0 0 10px" }}>{state.error}</div>}
      {isComplete && (
        <div className="sp-banner" style={{ margin: "0 0 14px", background: "var(--sp-teal-soft)", color: "#9fcfc0" }}>
          Season winner is already locked in.
        </div>
      )}
      <div className="sp-grid-2">
        {activeContestants.map((c) => (
          <form action={formAction} key={c.id}>
            <input type="hidden" name="contestantId" value={c.id} />
            <button
              type="submit"
              className="sp-contestant"
              style={{ width: "100%", border: "1px solid var(--sp-border)" }}
              disabled={pending || !isFinale || isComplete}
            >
              <div className="sp-avatar">
                {c.photo_url ? <img src={c.photo_url} alt={c.name} /> : c.name.slice(0, 2).toUpperCase()}
              </div>
              <p className="sp-c-name">{c.name}</p>
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}

export default function AdminView({
  pendingPlayers,
  approvedPlayers,
  currentUserId,
  activeContestants,
  allContestants,
  recentCorrections,
  currentWeek,
  isComplete,
  commissionerMessage,
  currentWeekPicks,
  outPlayerIds,
  picksLocked,
  seasonStarted,
  isFinale,
  finaleColumnExists,
  questions,
  totalPrizePool,
  buyInAmount,
  adminFeeAmount,
}) {
  const [tab, setTab] = useState("week");
  const tabs = [
    { id: "week", label: "This week" },
    { id: "picks", label: "Picks" },
    { id: "players", label: "Players", badge: pendingPlayers.length },
    { id: "messages", label: "Messages", badge: questions.filter((q) => !q.answered).length },
    { id: "setup", label: "Setup" },
  ];

  return (
    <div>
      <nav className="sp-tabs" style={{ overflowX: "auto" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={"sp-tab" + (tab === t.id ? " sp-tab-active" : "")}
            style={{ whiteSpace: "nowrap" }}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.badge > 0 && <span className="sp-pill">{t.badge}</span>}
          </button>
        ))}
      </nav>

      {tab === "week" && (
        <>
          <StartSeasonCard seasonStarted={seasonStarted} currentWeek={currentWeek} />
          <FinaleWeekCard
            currentWeek={currentWeek}
            isFinale={isFinale}
            isComplete={isComplete}
            columnExists={finaleColumnExists}
          />
          <LockPicksCard currentWeek={currentWeek} picksLocked={picksLocked} />
          {!isFinale && <CloseWeekCard currentWeek={currentWeek} activeContestants={activeContestants} />}
          <FinaleCard activeContestants={activeContestants} isComplete={isComplete} isFinale={isFinale} />
        </>
      )}

      {tab === "picks" && (
        <>
          <FixPickCard
            approvedPlayers={approvedPlayers}
            allContestants={allContestants}
            currentWeek={currentWeek}
            currentWeekPicks={currentWeekPicks}
          />
          <CurrentPicksCard
            approvedPlayers={approvedPlayers}
            currentWeekPicks={currentWeekPicks}
            currentWeek={currentWeek}
            outPlayerIds={outPlayerIds}
          />
        </>
      )}

      {tab === "players" && (
        <>
          {pendingPlayers.length > 0 && (
            <div className="sp-card">
              <div className="sp-section-title">Pending approvals</div>
              <p className="sp-section-sub">Confirm their $25 Venmo buy-in, then approve.</p>
              {pendingPlayers.map((p) => (
                <ApproveRow key={p.id} player={p} />
              ))}
            </div>
          )}
          <BulkApproveCard />
          <PlayersCard approvedPlayers={approvedPlayers} currentUserId={currentUserId} />
        </>
      )}

      {tab === "messages" && (
        <>
          <CommissionerMessageCard currentMessage={commissionerMessage} />
          <SendReminderCard />
          <QuestionsCard questions={questions} />
        </>
      )}

      {tab === "setup" && (
        <>
          <RosterCard />
          <CorrectionsCard allContestants={allContestants} recentCorrections={recentCorrections} />
          <PrizePoolCard
            currentAmount={totalPrizePool}
            buyInAmount={buyInAmount}
            adminFeeAmount={adminFeeAmount}
            approvedCount={approvedPlayers.length}
          />
        </>
      )}
    </div>
  );
}

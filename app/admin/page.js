import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import AdminView from "./AdminView";

// Sending reminder emails to the full player list is throttled to stay under
// Resend's rate limit, which can take longer than the platform's default
// function timeout for a large pool.
export const maxDuration = 60;

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, is_admin, is_approved")
    .eq("id", user.id)
    .single();

  if (!profile?.is_approved) redirect("/login");
  if (!profile?.is_admin) redirect("/");

  const { data: pendingPlayers } = await supabase
    .from("profiles")
    .select("id, display_name, email")
    .eq("is_approved", false)
    .order("display_name");

  const { data: approvedPlayers } = await supabase
    .from("profiles")
    .select("id, display_name, email, is_admin, chat_muted, venmo_handle")
    .eq("is_approved", true)
    .order("display_name");

  const { data: activeContestants } = await supabase
    .from("contestants")
    .select("id, name, tribe, photo_url")
    .eq("status", "active")
    .order("name");

  const { data: allContestants } = await supabase
    .from("contestants")
    .select("id, name, status, eliminated_week, tribe")
    .order("name");

  const { data: recentCorrections } = await supabase
    .from("corrections")
    .select("id, description, created_at")
    .order("created_at", { ascending: false })
    .limit(10);

  const { data: seasonState } = await supabase
    .from("season_state")
    .select("current_week, is_complete, commissioner_message, picks_locked, season_started, total_prize_pool, buy_in_amount, admin_fee_amount")
    .eq("id", 1)
    .single();
  const currentWeek = seasonState?.current_week ?? 1;

  // Separate from the query above so a missing is_finale column (0025 not run
  // yet) only turns off the Final week card instead of the whole page.
  const { data: finaleState } = await supabase
    .from("season_state")
    .select("is_finale")
    .eq("id", 1)
    .maybeSingle();
  const finaleColumnExists = finaleState != null;

  // RLS lets admins see current-week picks (unlike regular players, who only
  // see closed weeks) — that's what makes this live view possible.
  const { data: currentWeekPicks } = await supabase
    .from("picks")
    .select("player_id, contestants(name)")
    .eq("week", currentWeek);

  // A player is out once they picked someone in the very week that contestant
  // was eliminated — same rule as the Season Grid's buildGridData.
  // Only picks of eliminated contestants matter, which also keeps this well
  // under Supabase's 1000-row default limit as the season goes on.
  const { data: allPicks } = await supabase
    .from("picks")
    .select("player_id, week, contestants!inner(status, eliminated_week)")
    .eq("contestants.status", "eliminated");
  const outPlayerIds = [
    ...new Set(
      (allPicks || [])
        .filter((p) => p.contestants?.status === "eliminated" && p.contestants.eliminated_week === p.week)
        .map((p) => p.player_id)
    ),
  ];

  const { data: questions } = await supabase
    .from("questions")
    .select("id, question, answer, answered, created_at, profiles(display_name)")
    .order("answered", { ascending: true })
    .order("created_at", { ascending: false });

  return (
    <div>
      <div className="sp-header">
        <div className="sp-brand">
          <div className="sp-brand-mark">🛡️</div>
          <div>
            <div className="sp-display sp-brand-title">ADMIN</div>
            <div className="sp-brand-sub">Week {currentWeek}</div>
          </div>
        </div>
        <div className="sp-header-right">
          <Link href="/pick" className="sp-btn sp-btn-secondary">Pick screen</Link>
          <span className="sp-user-chip">👤 {profile.display_name}</span>
          <form action={signOut}>
            <button type="submit" className="sp-btn sp-btn-secondary">Sign out</button>
          </form>
        </div>
      </div>
      <main className="sp-main">
        <AdminView
          pendingPlayers={pendingPlayers || []}
          approvedPlayers={approvedPlayers || []}
          currentUserId={user.id}
          activeContestants={activeContestants || []}
          allContestants={allContestants || []}
          recentCorrections={recentCorrections || []}
          currentWeek={currentWeek}
          isComplete={!!seasonState?.is_complete}
          commissionerMessage={seasonState?.commissioner_message}
          currentWeekPicks={currentWeekPicks || []}
          outPlayerIds={outPlayerIds}
          picksLocked={!!seasonState?.picks_locked}
          seasonStarted={!!seasonState?.season_started}
          isFinale={!!finaleState?.is_finale}
          finaleColumnExists={finaleColumnExists}
          questions={questions || []}
          totalPrizePool={seasonState?.total_prize_pool}
          buyInAmount={seasonState?.buy_in_amount ?? 25}
          adminFeeAmount={seasonState?.admin_fee_amount ?? 2}
        />
      </main>
    </div>
  );
}

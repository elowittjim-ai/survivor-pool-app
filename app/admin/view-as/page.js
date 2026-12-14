import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadPickScreen } from "@/lib/pickScreen";
import PickView from "../../PickView";

// Admin-only: the pick screen exactly as one player sees it, read-only — for
// answering "why can't I pick X?" without logging in as them.
export default async function ViewAsPlayerPage({ searchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, is_approved")
    .eq("id", user.id)
    .single();
  if (!profile?.is_approved) redirect("/login");
  if (!profile?.is_admin) redirect("/");

  const playerId = String((await searchParams).player || "");
  const { data: player } = playerId
    ? await supabase.from("profiles").select("id, display_name").eq("id", playerId).maybeSingle()
    : { data: null };

  const screen = player ? await loadPickScreen(supabase, player.id) : null;

  return (
    <div>
      <div className="sp-header">
        <div className="sp-brand">
          <div className="sp-brand-mark">👁️</div>
          <div>
            <div className="sp-display sp-brand-title">VIEW AS PLAYER</div>
            <div className="sp-brand-sub">{player ? player.display_name : "No player chosen"}</div>
          </div>
        </div>
        <div className="sp-header-right">
          <Link href="/admin" className="sp-btn sp-btn-secondary">Back to Admin</Link>
        </div>
      </div>

      <main className="sp-main">
        {!player ? (
          <div className="sp-card">
            <p className="sp-section-sub">
              That player wasn&apos;t found. Go back to Admin → Picks and choose one.
            </p>
          </div>
        ) : (
          <>
            <div className="sp-banner" style={{ margin: "0 0 14px", background: "var(--sp-gold-soft)", color: "#e9c77a" }}>
              👁️ You&apos;re seeing {player.display_name}&apos;s pick screen. Nothing here can be changed.
            </div>
            {screen.outStatus ? (
              <div className="sp-card">
                <div className="sp-section-title">{player.display_name} is out for this season</div>
                <p className="sp-section-sub">
                  They picked {screen.outStatus.outContestant}, who was voted out in week{" "}
                  {screen.outStatus.outWeek}.
                </p>
                <div className="sp-status-out">💀 Eliminated week {screen.outStatus.outWeek}</div>
              </div>
            ) : (
              <PickView {...screen.pickViewProps} readOnly />
            )}
          </>
        )}
      </main>
    </div>
  );
}

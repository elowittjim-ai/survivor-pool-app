import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadPickScreen } from "@/lib/pickScreen";
import { signOut } from "../login/actions";
import PickView from "../PickView";
import TabNav from "../TabNav";

export default async function PickPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, is_approved, is_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_approved) {
    redirect("/login");
  }

  const { currentWeek, isComplete, outStatus, pickViewProps } = await loadPickScreen(supabase, user.id);

  return (
    <div>
      <div className="sp-header">
        <div className="sp-brand">
          <div className="sp-brand-mark">🔥</div>
          <div>
            <div className="sp-display sp-brand-title">SURVIVOR POOL</div>
            <div className="sp-brand-sub">Week {currentWeek}</div>
          </div>
        </div>
        <div className="sp-header-right">
          {profile.is_admin && (
            <Link href="/admin" className="sp-btn sp-btn-secondary">Admin</Link>
          )}
          <span className="sp-user-chip">👤 {profile.display_name}</span>
          <form action={signOut}>
            <button type="submit" className="sp-btn sp-btn-secondary">Sign out</button>
          </form>
        </div>
      </div>

      <TabNav active="pick" showResults={isComplete} />

      <main className="sp-main">
        {outStatus ? (
          <div className="sp-card">
            <div className="sp-section-title">You&apos;re out for this season</div>
            <p className="sp-section-sub">
              You picked {outStatus.outContestant}, who was voted out in week {outStatus.outWeek}.
            </p>
            <div className="sp-status-out">💀 Eliminated week {outStatus.outWeek}</div>
          </div>
        ) : (
          <PickView {...pickViewProps} />
        )}
      </main>
    </div>
  );
}

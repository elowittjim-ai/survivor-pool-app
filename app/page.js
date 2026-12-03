import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./login/actions";
import TabNav from "./TabNav";
import AskQuestionForm from "./AskQuestionForm";
import ChatView from "./chat/ChatView";
import EditNameForm from "./EditNameForm";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, is_approved, is_admin, chat_muted")
    .eq("id", user.id)
    .single();

  if (!profile?.is_approved) {
    redirect("/login");
  }

  const { data: seasonState } = await supabase
    .from("season_state")
    .select("current_week, is_complete, commissioner_message")
    .eq("id", 1)
    .single();
  const currentWeek = seasonState?.current_week ?? 1;

  // Its own query so a not-yet-migrated is_finale column can't break the one above.
  const { data: finaleState } = await supabase
    .from("season_state")
    .select("is_finale")
    .eq("id", 1)
    .maybeSingle();
  const isFinale = !!finaleState?.is_finale;

  const { data: myQuestions } = await supabase
    .from("questions")
    .select("id, question, answer, answered, created_at")
    .eq("player_id", user.id)
    .order("created_at", { ascending: false });

  const { data: messages } = await supabase
    .from("chat_messages")
    .select("id, author_id, content, flagged, deleted, created_at, profiles(display_name, is_admin)")
    .order("created_at");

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

      <TabNav active="home" showResults={!!seasonState?.is_complete} />

      <main className="sp-main">
        <div className="sp-hero">
          <img src="/survivor-logo.png" alt="Survivor" className="sp-hero-logo" />
          <div className="sp-display sp-hero-title">Welcome back, {profile.display_name}</div>
          <p className="sp-hero-sub">
            {isFinale
              ? "It's finale week — pick who you think will win it all."
              : `Week ${currentWeek} is underway — outwit, outplay, outlast.`}
          </p>
          <div style={{ marginTop: 8 }}>
            <EditNameForm currentName={profile.display_name} />
          </div>
          <Link href="/pick" className="sp-btn sp-btn-primary" style={{ marginTop: 14 }}>
            {isFinale ? "🏆 Pick the winner" : <>🔥 Make this week&apos;s pick</>}
          </Link>
        </div>

        <ChatView
          messages={messages || []}
          currentUserId={user.id}
          isAdmin={!!profile.is_admin}
          isMuted={!!profile.chat_muted}
        />

        {seasonState?.commissioner_message && (
          <div className="sp-card">
            <div className="sp-section-title">📣 From the Commissioner</div>
            <p className="sp-section-sub" style={{ whiteSpace: "pre-wrap" }}>
              {seasonState.commissioner_message}
            </p>
          </div>
        )}

        <AskQuestionForm questions={myQuestions || []} />
      </main>
    </div>
  );
}
